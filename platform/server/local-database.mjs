import { spawn } from 'node:child_process';
import { access, mkdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const serverDirectory = fileURLToPath(new URL('./', import.meta.url));
const runtimeDirectory = path.join(serverDirectory, 'runtime');
const dataDirectory = path.join(runtimeDirectory, 'data');
const logDirectory = path.join(runtimeDirectory, 'logs');
const executable = path.join(runtimeDirectory, 'mongodb', 'bin', 'mongod.exe');
const uri = 'mongodb://127.0.0.1:27017';
const databaseName = 'coffee_and_books';

function localError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function sameDirectory(first, second) {
  try {
    const [left, right] = await Promise.all([realpath(first), realpath(second)]);
    return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
  } catch { return false; }
}

async function inspectDatabase(MongoClient) {
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 700, connectTimeoutMS: 700, socketTimeoutMS: 1000,
    maxPoolSize: 1,
  });
  try {
    await client.connect();
    const admin = client.db('admin');
    await admin.command({ ping: 1 });
    const [options, status] = await Promise.all([
      admin.command({ getCmdLineOpts: 1 }), admin.command({ serverStatus: 1 }),
    ]);
    const bind = options.parsed?.net?.bindIp;
    const matchingPath = await sameDirectory(options.parsed?.storage?.dbPath || '', dataDirectory);
    if (bind !== '127.0.0.1' || !matchingPath || !Number.isInteger(status.pid)) {
      throw localError('LOCAL_MONGODB_CONFLICT', 'Порт 27017 занят другой MongoDB. Её процесс не изменён.');
    }
    return { pid: status.pid };
  } catch (error) {
    if (error.code === 'LOCAL_MONGODB_CONFLICT') throw error;
    return null;
  } finally { await client.close().catch(() => {}); }
}

export async function startLocalDatabase() {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw localError('LOCAL_MONGODB_PLATFORM', 'Локальная сборка MongoDB предназначена для Windows x64.');
  }
  const { MongoClient } = await import('mongodb');
  const existing = await inspectDatabase(MongoClient);
  if (existing) {
    return { uri, databaseName, pid: existing.pid, owned: false, async close() {} };
  }
  try { await access(executable); }
  catch {
    throw localError('LOCAL_MONGODB_NOT_INSTALLED', 'Локальные файлы MongoDB ещё не установлены.');
  }
  await Promise.all([mkdir(dataDirectory, { recursive: true }), mkdir(logDirectory, { recursive: true })]);
  const child = spawn(executable, [
    '--bind_ip', '127.0.0.1', '--port', '27017',
    '--dbpath', dataDirectory,
    '--logpath', path.join(logDirectory, 'mongodb.log'), '--logappend',
  ], {
    cwd: serverDirectory, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
  });
  let exited = false;
  let spawnFailure;
  child.once('error', error => { spawnFailure = error; });
  const exitPromise = new Promise(resolve => {
    child.once('exit', (code, signal) => { exited = true; resolve({ code, signal }); });
    child.once('error', () => { exited = true; resolve({ code: null, signal: null }); });
  });
  child.stderr.on('data', () => {});

  let closing;
  function close() {
    closing ??= (async () => {
      if (exited) return;
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 700, connectTimeoutMS: 700, socketTimeoutMS: 1500,
        maxPoolSize: 1,
      });
      try {
        await client.connect();
        const admin = client.db('admin');
        const status = await admin.command({ serverStatus: 1 });
        if (!exited && status.pid === child.pid) {
          await admin.command({ shutdown: 1, timeoutSecs: 3 }).catch(() => {});
        }
      } catch {
      } finally { await client.close().catch(() => {}); }
      await Promise.race([exitPromise, delay(4000, undefined, { ref: false })]);
      if (!exited) {
        child.kill('SIGTERM');
        await Promise.race([exitPromise, delay(4000, undefined, { ref: false })]);
      }
      if (!exited) throw localError('LOCAL_MONGODB_STOP_FAILED', 'Собственный процесс MongoDB не завершился.');
    })();
    return closing;
  }

  try {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (exited || spawnFailure) {
        throw localError('LOCAL_MONGODB_START_FAILED', 'Локальная MongoDB завершилась при запуске. Проверьте её журнал.');
      }
      const ready = await inspectDatabase(MongoClient);
      if (ready && !exited && ready.pid === child.pid) {
        return { uri, databaseName, pid: child.pid, owned: true, close };
      }
      await delay(200);
    }
    throw localError('LOCAL_MONGODB_TIMEOUT', 'Локальная MongoDB не стала доступной за отведённое время.');
  } catch (error) {
    await close();
    throw error;
  }
}
