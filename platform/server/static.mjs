import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
const CLIENT_PATHS = new Set(['/', '/menu', '/booking', '/events', '/contacts']);

export async function serveStatic(request, response, pathname, root) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return false; }
  if (decoded.includes('\0') || decoded.includes('\\')) return false;
  const relative = CLIENT_PATHS.has(decoded.replace(/\/$/, '') || '/') ? 'index.html' : decoded.slice(1);
  if (!relative || relative.split('/').some(part => part.startsWith('.'))) return false;
  const resolvedRoot = path.resolve(root);
  const filename = path.resolve(resolvedRoot, relative);
  if (!filename.startsWith(resolvedRoot + path.sep)) return false;
  try {
    const [actualRoot, actualFile] = await Promise.all([realpath(resolvedRoot), realpath(filename)]);
    if (!actualFile.startsWith(actualRoot + path.sep)) return false;
    if (!(await stat(actualFile)).isFile()) return false;
    const content = await readFile(actualFile);
    response.writeHead(200, {
      'Content-Type': TYPES[path.extname(actualFile).toLowerCase()] || 'application/octet-stream',
      'Content-Length': content.length,
      'Cache-Control': path.extname(actualFile) === '.html' ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
    return true;
  } catch {
    return false;
  }
}
