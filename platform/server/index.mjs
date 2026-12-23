import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequestHandler } from './application.mjs';
import { createStorage } from './storage.mjs';
export { HttpError } from './http.mjs';
export { startLocalDatabase } from './local-database.mjs';
export { prepareLocalDatabaseRuntime } from './windows-runtime.mjs';
export {
  validateFields, nameField, messageField, contactField, phoneField, emailField,
  dateField, timeField, guestsField, monthField,
} from './validation.mjs';

export async function startServer({ host, port, mongoUri, databaseName, staticDir } = {}) {
  const hostname = host ?? process.env.HOST ?? '127.0.0.1';
  const listenPort = port ?? Number(process.env.PORT ?? 3000);
  if (typeof hostname !== 'string' || !hostname.trim() ||
      !Number.isInteger(listenPort) || listenPort < 0 || listenPort > 65535) {
    throw new Error('Проверьте HOST и PORT в параметрах запуска.');
  }
  const storage = await createStorage({
    mongoUri: mongoUri ?? process.env.MONGODB_URI,
    databaseName: databaseName ?? process.env.MONGODB_DATABASE,
  });
  const clientRoot = staticDir ?? fileURLToPath(new URL('../client/dist/', import.meta.url));
  const server = createServer(createRequestHandler({ storage, staticDir: clientRoot }));
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(listenPort, hostname, () => { server.off('error', reject); resolve(); });
    });
  } catch (error) {
    await storage.close();
    throw error;
  }
  const address = server.address();
  const displayHost = address.address.includes(':') ? '[' + address.address + ']' : address.address;
  let closing;
  function close() {
    closing ??= (async () => {
      try {
        await new Promise((resolve, reject) => {
          server.close(error => error && error.code !== 'ERR_SERVER_NOT_RUNNING' ? reject(error) : resolve());
          server.closeIdleConnections();
        });
      } finally {
        await storage.close();
      }
    })();
    return closing;
  }
  return { server, url: 'http://' + displayHost + ':' + address.port, close };
}
