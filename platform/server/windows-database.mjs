import { existsSync, createReadStream, createWriteStream } from 'node:fs';
import { lstat, realpath, mkdir, rename, rm } from 'node:fs/promises';
import { release } from 'node:os';
import { createGunzip } from 'node:zlib';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./runtime/', import.meta.url));
const versions = {
  windows10: { version: '6.0.30', size: 57519104, hash: 'f38a2d00180a5b1ffb93e1f6f839eb62b82556d21704d4ed38f0b26505931750' },
  windows11: { version: '9.0.9', size: 169361408, hash: '8a3fe3ee33999bee35553e7c1862f4ceff4e4591d5727ac8c66a9cf4a9e25c0b' },
};

export function getWindowsDatabaseProfile({
  platform = process.platform, arch = process.arch, osRelease = release(),
  enabled = existsSync(path.join(root, 'windows-compatibility.json')),
} = {}) {
  if (!enabled) return null;
  const match = /^(\d+)\.(\d+)\.(\d+)(?:\.|$)/.exec(osRelease);
  if (platform !== 'win32' || arch !== 'x64' || !match ||
      Number(match[1]) !== 10 || Number(match[3]) < 17763) {
    throw new Error('Готовый комплект требует Windows 10 версии 1809 или новее либо Windows 11, x64.');
  }
  const id = Number(match[3]) >= 22000 ? 'windows11' : 'windows10';
  const directory = path.join(root, 'mongodb-' + id);
  return {
    id, ...versions[id], directory,
    executable: path.join(directory, 'bin', 'mongod.exe'),
    dataDirectory: path.join(root, 'data-' + id),
    logDirectory: path.join(root, 'logs-' + id),
    stateFile: path.join(root, 'local-database-' + id + '.json'),
  };
}

async function verifiedFile(filename, spec) {
  try {
    const stat = await lstat(filename);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== spec.size) return false;
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(filename)) hash.update(chunk);
    return hash.digest('hex') === spec.hash;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function prepareWindowsDatabase() {
  const profile = getWindowsDatabaseProfile();
  if (!profile || await verifiedFile(profile.executable, profile)) return profile;
  const compressed = profile.executable + '.gz';
  const stat = await lstat(compressed).catch(() => null);
  if (!stat?.isFile() || stat.isSymbolicLink()) {
    throw new Error('В комплекте отсутствует MongoDB ' + profile.version + '. Распакуйте полный архив в новую папку.');
  }
  const bin = path.dirname(profile.executable);
  await mkdir(bin, { recursive: true });
  if ((await realpath(bin)).toLowerCase() !== bin.toLowerCase()) {
    throw new Error('Каталог MongoDB не должен перенаправляться за границы комплекта.');
  }
  const temporary = profile.executable + '.preparing-' + randomUUID();
  let total = 0;
  const hash = createHash('sha256');
  const validate = new Transform({
    transform(chunk, encoding, callback) {
      total += chunk.length;
      if (total > profile.size) return callback(new Error('Неверный размер MongoDB.'));
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  try {
    await pipeline(createReadStream(compressed), createGunzip(), validate, createWriteStream(temporary, { flags: 'wx' }));
    if (total !== profile.size || hash.digest('hex') !== profile.hash) throw new Error('Не совпал SHA256 MongoDB.');
    await rename(temporary, profile.executable);
    return profile;
  } finally { await rm(temporary, { force: true }); }
}
