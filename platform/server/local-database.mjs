import { spawn } from 'node:child_process';
import { access, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { getWindowsDatabaseProfile } from './windows-database.mjs';

const serverDirectory = fileURLToPath(new URL('./', import.meta.url));
const runtimeDirectory = path.join(serverDirectory, 'runtime');
const dataDirectory = path.join(runtimeDirectory, 'data');
const logDirectory = path.join(runtimeDirectory, 'logs');
const executable = path.join(runtimeDirectory, 'mongodb', 'bin', 'mongod.exe');
const stateFile = path.join(runtimeDirectory, 'local-database.json');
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

async function inspectDatabase(MongoClient, uri, expectedPid, selectedDataDirectory = dataDirectory) {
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
    const matchingPath = await sameDirectory(options.parsed?.storage?.dbPath || '', selectedDataDirectory);
    if (bind !== '127.0.0.1' || !matchingPath || !Number.isInteger(status.pid)
      || (expectedPid !== undefined && status.pid !== expectedPid)) {
      throw localError('LOCAL_MONGODB_CONFLICT', 'Локальный порт занят другой MongoDB. Её процесс не изменён.');
    }
    return { pid: status.pid };
  } catch (error) {
    if (error.code === 'LOCAL_MONGODB_CONFLICT') throw error;
    return null;
  } finally { await client.close().catch(() => {}); }
}

async function readState(selectedStateFile = stateFile) {
  try {
    const state = JSON.parse(await readFile(selectedStateFile, 'utf8'));
    if (Number.isInteger(state?.port) && state.port > 0 && state.port <= 65535 && state.port !== 27017
      && Number.isInteger(state.pid) && state.pid > 0) return state;
  } catch {}
  return null;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 0 }, () => {
      const port = server.address()?.port;
      server.close(error => {
        if (error) reject(error);
        else if (!Number.isInteger(port) || port <= 0 || port > 65535 || port === 27017) {
          reject(localError('LOCAL_MONGODB_PORT', 'Не удалось выбрать отдельный локальный порт MongoDB.'));
        } else resolve(port);
      });
    });
  });
}

async function requireExecutable(selectedExecutable = executable) {
  try { await access(selectedExecutable); }
  catch { throw localError('LOCAL_MONGODB_NOT_INSTALLED', 'Локальные файлы MongoDB ещё не установлены.'); }
}

export async function startLocalDatabase({ isolated = false } = {}) {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw localError('LOCAL_MONGODB_PLATFORM', 'Локальная сборка MongoDB предназначена для Windows x64.');
  }
  const { MongoClient } = await import('mongodb');
  const profile = isolated ? getWindowsDatabaseProfile() : null;
  const selectedExecutable = profile?.executable ?? executable;
  const selectedDataDirectory = profile?.dataDirectory ?? dataDirectory;
  const selectedLogDirectory = profile?.logDirectory ?? logDirectory;
  const selectedStateFile = profile?.stateFile ?? stateFile;
  let port = 27017;
  let uri = 'mongodb://127.0.0.1:' + port;
  if (isolated) {
    await requireExecutable(selectedExecutable);
    const state = await readState(selectedStateFile);
    if (state) {
      const savedUri = 'mongodb://127.0.0.1:' + state.port;
      try {
        const existing = await inspectDatabase(MongoClient, savedUri, state.pid, selectedDataDirectory);
        if (existing) return { uri: savedUri, databaseName, pid: existing.pid, owned: false, async close() {} };
      } catch (error) {
        if (error.code !== 'LOCAL_MONGODB_CONFLICT') throw error;
      }
    }
    port = await freePort();
    uri = 'mongodb://127.0.0.1:' + port;
  } else {
    const existing = await inspectDatabase(MongoClient, uri, undefined, selectedDataDirectory);
    if (existing) return { uri, databaseName, pid: existing.pid, owned: false, async close() {} };
    await requireExecutable(selectedExecutable);
  }
  await Promise.all([mkdir(selectedDataDirectory, { recursive: true }), mkdir(selectedLogDirectory, { recursive: true })]);
  const child = spawn(selectedExecutable, [
    '--bind_ip', '127.0.0.1', '--port', String(port),
    '--dbpath', selectedDataDirectory,
    '--logpath', path.join(selectedLogDirectory, 'mongodb.log'), '--logappend',
  ], {
    cwd: serverDirectory, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
  });
  let exited = false;
  let exitCode;
  let spawnFailure;
  child.once('error', error => { spawnFailure = error; });
  const exitPromise = new Promise(resolve => {
    child.once('exit', (code, signal) => { exited = true; exitCode = code; resolve({ code, signal }); });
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
        if (exitCode === 3221225781 || exitCode === -1073741515) {
          throw localError('LOCAL_MONGODB_MISSING_RUNTIME', 'Не найдены системные компоненты для запуска MongoDB. Проверьте наличие Microsoft Visual C++ Runtime.');
        }
        throw localError('LOCAL_MONGODB_START_FAILED', 'Локальная MongoDB завершилась при запуске. Проверьте её журнал.');
      }
      const ready = await inspectDatabase(MongoClient, uri, child.pid, selectedDataDirectory);
      if (ready && !exited && ready.pid === child.pid) {
        if (isolated) await writeFile(selectedStateFile, JSON.stringify({ port, pid: child.pid }) + '\n', 'utf8');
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
