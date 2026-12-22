import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(join(root, 'package.json'));

export function checkEnvironment() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 24)) {
    throw new Error('Для запуска нужен Node.js версии 22.24 или новее.');
  }
  for (const name of ['react', 'react-dom', 'vite', 'mongodb']) {
    try { require.resolve(name); }
    catch { throw new Error('Не установлены зависимости проекта. Выполните npm ci в папке приложения.'); }
  }
}

function runVite(args) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), ...args], { cwd: root, stdio: 'inherit', windowsHide: true });
    child.once('error', rejectRun);
    child.once('exit', (code) => code === 0 ? resolveRun() : rejectRun(new Error('Сборка завершилась с ошибкой. Проверьте сообщения выше.')));
  });
}

export async function launch() {
  checkEnvironment();
  const envFile = join(root, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  process.chdir(root);
  const dev = process.argv.includes('--dev');
  const viteConfig = join(root, 'platform/client/vite.config.mjs');
  if (!existsSync(viteConfig)) throw new Error('Файлы интерфейса ещё не готовы: отсутствует конфигурация сборки.');
  if (!dev) await runVite(['build', '--config', viteConfig]);
  const { startServer, startLocalDatabase } = await import('../server/index.mjs');
  let localDatabase;
  const serverOptions = {};
  if (!process.env.MONGODB_URI?.trim()) {
    try {
      localDatabase = await startLocalDatabase();
      serverOptions.mongoUri = localDatabase.uri;
      serverOptions.databaseName = process.env.MONGODB_DATABASE?.trim() || localDatabase.databaseName;
    } catch (error) {
      console.warn(error.message);
    }
  }
  let app;
  try { app = await startServer(serverOptions); }
  catch (error) { await localDatabase?.close(); throw error; }
  const address = app.url ?? 'http://127.0.0.1:3000';
  console.log('Сервер запущен: ' + address);
  try {
    const response = await fetch(new URL('/api/health', address));
    const health = await response.json();
    if (health.data?.database !== 'ready') {
      console.warn('MongoDB не подключена. Страницы доступны, сохранение форм пока недоступно.');
    }
  } catch {
    console.warn('Не удалось проверить готовность базы данных.');
  }
  let client;
  if (dev) {
    client = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), '--config', viteConfig, '--host', '127.0.0.1'], { cwd: root, stdio: 'inherit', windowsHide: true });
    client.once('error', (error) => { console.error(error.message); void shutdown(); });
    client.once('exit', () => { void shutdown(); });
  }
  let closing = false;
  async function shutdown() {
    if (closing) return;
    closing = true;
    if (client && !client.killed) client.kill();
    try { await app.close(); } finally { await localDatabase?.close(); }
  }
  process.once('SIGINT', () => { void shutdown(); });
  process.once('SIGTERM', () => { void shutdown(); });
  return { ...app, close: shutdown };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  launch().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
