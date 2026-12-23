import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(join(root, 'package.json'));
const dependencies = ['react', 'react-dom', 'vite', 'mongodb', 'nodemailer'];

export function checkEnvironment({ nodeVersion = process.versions.node, resolveDependency = name => require.resolve(name), portable = false } = {}) {
  const [major, minor] = nodeVersion.split('.').map(Number);
  if (!Number.isInteger(major) || !Number.isInteger(minor) || major < 22 || (major === 22 && minor < 24)) {
    throw new Error('Для запуска нужен Node.js версии 22.24 или новее.');
  }
  return dependencies.filter(name => !portable || name !== 'vite').filter(name => {
    try { resolveDependency(name); return false; }
    catch { return true; }
  });
}

function runCommand(command, args, options = {}, spawnProcess = spawn) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawnProcess(command, args, { cwd: root, stdio: 'inherit', windowsHide: true, shell: false, ...options });
    child.once('error', rejectRun);
    child.once('close', code => code === 0 ? resolveRun() : rejectRun(new Error('Процесс завершился с кодом ' + code + '.')));
  });
}

export async function installDependencies({ spawnProcess = spawn, platform = process.platform, fileExists = existsSync } = {}) {
  if (!fileExists(join(root, 'package-lock.json'))) throw new Error('Не найден package-lock.json. Установка зависимостей отменена.');
  const args = ['ci', '--include=dev', '--cache', join(root, 'platform/launcher/.npm-cache')];
  const npmCli = join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
  try {
    if (fileExists(npmCli)) {
      await runCommand(process.execPath, [npmCli, ...args], {}, spawnProcess);
    } else if (platform === 'win32') {
      await runCommand(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm ci --include=dev --cache platform\\launcher\\.npm-cache'], {}, spawnProcess);
    } else {
      await runCommand('npm', args, {}, spawnProcess);
    }
  } catch {
    throw new Error('Не удалось установить зависимости проекта. Проверьте сообщения npm выше и доступ к интернету.');
  }
}

export async function ensureDependencies({ install = installDependencies, portable = false, ...checks } = {}) {
  const missing = checkEnvironment({ ...checks, portable });
  if (missing.length === 0) return { installed: false };
  if (portable) throw new Error('Готовый комплект неполон: отсутствуют библиотеки ' + missing.join(', ') + '. Распакуйте полный комплект заново.');
  console.log('Устанавливаются зависимости проекта: ' + missing.join(', ') + '.');
  await install();
  if (checkEnvironment(checks).length) throw new Error('После установки обязательные зависимости проекта недоступны.');
  return { installed: true };
}

async function openSystemBrowser(address) {
  const command = process.platform === 'win32' ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', address] : [address];
  await runCommand(command, args, { stdio: 'ignore' });
}

export async function openSite(address, { args = process.argv.slice(2), env = process.env, opener = openSystemBrowser } = {}) {
  if (!args.includes('--open') || env.OPEN_BROWSER === '0') return false;
  const url = new URL(address);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || /[\u0000-\u0020\u007f"<>`]/.test(address)) {
    throw new Error('Недопустимый адрес сайта для открытия браузера.');
  }
  await opener(url.href);
  return true;
}

function runVite(args) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), ...args], { cwd: root, stdio: 'inherit', windowsHide: true });
    child.once('error', rejectRun);
    child.once('exit', (code) => code === 0 ? resolveRun() : rejectRun(new Error('Сборка завершилась с ошибкой. Проверьте сообщения выше.')));
  });
}

export async function startAvailableServer(startServer, options = {}) {
  try { return await startServer(options); }
  catch (error) {
    if (error?.code !== 'EADDRINUSE') throw error;
    console.warn('Порт сайта занят. Выбирается свободный порт.');
    return startServer({ ...options, port: 0 });
  }
}

export async function launch({
  args = process.argv.slice(2), opener, env = process.env,
  nodeVersion, resolveDependency, install,
  fileExists = existsSync, loadEnvFile = path => process.loadEnvFile(path),
  build = runVite, loadServer = () => import('../server/index.mjs'),
  fetchHealth = fetch, spawnProcess = spawn,
} = {}) {
  const portable = args.includes('--portable');
  const dev = args.includes('--dev');
  if (portable && dev) throw new Error('Режим --portable несовместим с --dev. Запускайте готовый комплект без --dev.');
  await ensureDependencies({ portable, nodeVersion, resolveDependency, install });
  const viteConfig = join(root, 'platform/client/vite.config.mjs');
  if (portable) {
    if (!fileExists(join(root, 'platform/client/dist/index.html'))) throw new Error('Готовый комплект неполон: отсутствует platform/client/dist/index.html. Распакуйте полный комплект заново.');
  } else if (!fileExists(viteConfig)) {
    throw new Error('Файлы интерфейса ещё не готовы: отсутствует конфигурация сборки.');
  }
  const envFile = join(root, '.env');
  if (fileExists(envFile)) loadEnvFile(envFile);
  process.chdir(root);
  if (!portable && !dev) await build(['build', '--config', viteConfig]);
  const { startServer, startLocalDatabase, prepareLocalDatabaseRuntime } = await loadServer();
  let localDatabase;
  const serverOptions = {};
  if (portable) {
    if (typeof prepareLocalDatabaseRuntime !== 'function') {
      throw new Error('Готовый комплект неполон: отсутствует функция подготовки библиотек MongoDB. Распакуйте полный комплект заново.');
    }
    await prepareLocalDatabaseRuntime();
    localDatabase = await startLocalDatabase({ isolated: true });
    if (typeof localDatabase?.uri !== 'string' || !localDatabase.uri.trim() ||
        typeof localDatabase?.databaseName !== 'string' || !localDatabase.databaseName.trim()) {
      await localDatabase?.close?.();
      throw new Error('Не получены параметры собственной MongoDB готового комплекта. Запуск остановлен.');
    }
    serverOptions.mongoUri = localDatabase.uri;
    serverOptions.databaseName = localDatabase.databaseName;
  } else if (!env.MONGODB_URI?.trim()) {
    try {
      localDatabase = await startLocalDatabase();
      serverOptions.mongoUri = localDatabase.uri;
      serverOptions.databaseName = env.MONGODB_DATABASE?.trim() || localDatabase.databaseName;
    } catch (error) {
      console.warn(error.message);
      serverOptions.mongoUri = 'mongodb://127.0.0.1:27017';
      serverOptions.databaseName = env.MONGODB_DATABASE?.trim() || 'coffee_and_books';
      console.log('Проверяется локальный сервер MongoDB на 127.0.0.1:27017.');
    }
  }
  let app;
  try { app = await startAvailableServer(startServer, serverOptions); }
  catch (error) { await localDatabase?.close(); throw error; }
  const address = app.url ?? 'http://127.0.0.1:3000';
  console.log('Сервер запущен: ' + address);
  try {
    const response = await fetchHealth(new URL('/api/health', address));
    const health = await response.json();
    if (health.data?.database !== 'ready') {
      console.warn('MongoDB не подключена. Страницы доступны, сохранение форм пока недоступно.');
    }
  } catch {
    console.warn('Не удалось проверить готовность базы данных.');
  }
  let client;
  if (dev) {
    client = spawnProcess(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), '--config', viteConfig, '--host', '127.0.0.1'], { cwd: root, stdio: 'inherit', windowsHide: true });
    client.once('error', (error) => { console.error(error.message); void shutdown(); });
    client.once('exit', () => { void shutdown(); });
  }
  let closing = false;
  async function shutdown() {
    if (closing) return;
    closing = true;
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    if (client && !client.killed) client.kill();
    try { await app.close(); } finally { await localDatabase?.close(); }
  }
  function onSignal() { void shutdown(); }
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  try { await openSite(address, { args, env, opener }); }
  catch { console.warn('Не удалось открыть браузер. Откройте адрес сайта: ' + address); }
  return { ...app, close: shutdown };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  launch().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
