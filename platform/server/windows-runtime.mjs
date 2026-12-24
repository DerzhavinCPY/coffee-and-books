import * as filesystem from 'node:fs/promises';
import { get } from 'node:https';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareWindowsDatabase } from './windows-database.mjs';

const directoryDefault = fileURLToPath(new URL('./runtime/mongodb/', import.meta.url));
const packageUrl = 'https://download.visualstudio.microsoft.com/download/pr/ced55bd0-7b56-4221-832d-ba87f2f40e8c/CC0FF0EB1DC3F5188AE6300FAEF32BF5BEEBA4BDD6E8E445A9184072096B713B/VC_redist.x64.exe';
const packageSize = 25635768;
const packageHash = 'cc0ff0eb1dc3f5188ae6300faef32bf5beeba4bdd6e8e445a9184072096b713b';
const files = [
  { entry: 'msvcp140.dll_amd64', target: 'bin/msvcp140.dll', size: 557728, hash: '0f885b509a685d2bbfa652fed26b5fb31d88fbdab0a978c641d1c7b8aa460aa9' },
  { entry: 'msvcp140_1.dll_amd64', target: 'bin/msvcp140_1.dll', size: 35952, hash: 'bfad5aef4c63a669e3c140655cdfdf395b6c979b400a447bd5dcb65ed8826c3d' },
  { entry: 'vcruntime140.dll_amd64', target: 'bin/vcruntime140.dll', size: 124544, hash: 'd5e4d9a3e835fa679450145d6a7d94e36573a509317111904d9b3712c30d9066' },
  { entry: 'vcruntime140_1.dll_amd64', target: 'bin/vcruntime140_1.dll', size: 49792, hash: '1f2d41c4aa5db0bc33ebf7b66d72943a817d7ce6cbe880502a9403823633093f' },
  { entry: 'u4', target: 'LICENSE-Microsoft.rtf', size: 9235, hash: '8099dc3cf9502c335da829e5c755948a12e3e6de490eb492a99deb673d883d8b' },
  { entry: 'u24', target: 'LICENSE-Microsoft-ru.rtf', size: 31981, hash: '1bb3fb55b8a13fa3bafffe72f5b1ed8b57a63bd4d8654bb6dc5b9011ce803b44' },
];

function runtimeError(code, message, cause) {
  return Object.assign(new Error(message, cause ? { cause } : undefined), { code });
}

function inside(root, filename) {
  const relative = path.relative(root, filename);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw runtimeError('LOCAL_RUNTIME_PATH', 'Недопустимый путь подготовки компонентов MongoDB.');
  }
  return filename;
}

function digest(buffer) { return createHash('sha256').update(buffer).digest('hex'); }

function downloadPackage(url) {
  return new Promise((resolve, reject) => {
    let request;
    const timer = setTimeout(() => request?.destroy(runtimeError('LOCAL_RUNTIME_NETWORK', 'Загрузка Runtime не завершилась за 120 секунд. Проверьте доступ к интернету.')), 120000);
    const finish = (error, bytes) => {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(bytes);
    };
    try { request = get(url, { rejectUnauthorized: true, timeout: 30000 }, response => {
      if (response.statusCode !== 200) {
        response.destroy();
        finish(runtimeError('LOCAL_RUNTIME_NETWORK', 'Сервер Microsoft не предоставил пакет Runtime. Проверьте доступ к интернету.'));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > packageSize) {
          response.destroy(runtimeError('LOCAL_RUNTIME_PACKAGE', 'Размер пакета Runtime превышает ожидаемый.'));
        } else chunks.push(chunk);
      });
      response.once('error', error => finish(error));
      response.once('aborted', () => finish(runtimeError('LOCAL_RUNTIME_NETWORK', 'Загрузка Runtime прервана. Проверьте доступ к интернету.')));
      response.once('end', () => finish(null, Buffer.concat(chunks)));
    }); } catch (error) { finish(error); return; }
    request.once('timeout', () => request.destroy(new Error('timeout')));
    request.once('error', error => finish(error));
  });
}

function expandFile(command, source, entry, destination, spawnProcess) {
  return new Promise((resolve, reject) => {
    const child = spawnProcess(command, ['-F:' + entry, source, destination], {
      cwd: destination, shell: false, windowsHide: true, stdio: 'ignore',
    });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error('expand: ' + code)));
  });
}

function cabinet(buffer, offset, size, headerSize = size) {
  if (offset < 0 || offset + size > buffer.length) throw runtimeError('LOCAL_RUNTIME_PACKAGE', 'Повреждены границы CAB в пакете Runtime.');
  const cab = buffer.subarray(offset, offset + size);
  if (cab.length < 36 || cab.toString('ascii', 0, 4) !== 'MSCF' || cab.readUInt32LE(8) !== headerSize) {
    throw runtimeError('LOCAL_RUNTIME_PACKAGE', 'Неверный заголовок CAB в пакете Runtime.');
  }
  return cab;
}

export async function prepareLocalDatabaseRuntime({
  directory, download = downloadPackage, spawnProcess = spawn,
  filesystem: fs = filesystem, sha256 = digest, systemRoot = process.env.SystemRoot,
  platform = process.platform, arch = process.arch, report = console.log,
} = {}) {
  if (directory === undefined) {
    const profile = await prepareWindowsDatabase();
    directory = profile?.directory ?? directoryDefault;
  }
  if (typeof directory !== 'string' || !directory.trim()) throw runtimeError('LOCAL_RUNTIME_PATH', 'Не задан каталог компонентов MongoDB.');
  const root = path.resolve(directory);
  let temporary;
  const matches = (bytes, file) => Buffer.isBuffer(bytes) && bytes.length === file.size && sha256(bytes) === file.hash;
  async function checkFile(filename, file) {
    try {
      const stat = await fs.lstat(filename);
      if (stat.isSymbolicLink() || !stat.isFile()) throw runtimeError('LOCAL_RUNTIME_PATH', 'Файл Runtime не должен быть ссылкой или каталогом.');
      return matches(await fs.readFile(filename), file);
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }
  async function checkDirectory(filename) {
    const actual = await fs.realpath(filename);
    const same = platform === 'win32' ? actual.toLowerCase() === filename.toLowerCase() : actual === filename;
    if (!same) throw runtimeError('LOCAL_RUNTIME_PATH', 'Каталог Runtime не должен перенаправлять запись за свои границы.');
  }
  try {
    await fs.mkdir(root, { recursive: true });
    await checkDirectory(root);
    try { await checkDirectory(path.join(root, 'bin')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    let prepared = true;
    for (const file of files) {
      if (!await checkFile(inside(root, path.join(root, file.target)), file)) prepared = false;
    }
    if (prepared) return { downloaded: false };
    if (platform !== 'win32' || arch !== 'x64') throw runtimeError('LOCAL_RUNTIME_PLATFORM', 'Подготовка Runtime поддерживается только в Windows x64.');
    if (typeof systemRoot !== 'string' || !path.win32.isAbsolute(systemRoot)) {
      throw runtimeError('LOCAL_RUNTIME_EXPAND', 'Не найден системный каталог Windows для expand.exe.');
    }
    const command = path.win32.join(systemRoot, 'System32', 'expand.exe');
    temporary = await fs.mkdtemp(path.join(root, '.prepare-runtime-'));
    inside(root, temporary);
    await checkDirectory(temporary);
    const innerDirectory = path.join(temporary, 'inner');
    const dllDirectory = path.join(temporary, 'dlls');
    const licenseDirectory = path.join(temporary, 'licenses');
    const stage = path.join(temporary, 'stage');
    await Promise.all([innerDirectory, dllDirectory, licenseDirectory, path.join(stage, 'bin')].map(folder => fs.mkdir(folder, { recursive: true })));
    let bytes;
    report('Подготавливаются компоненты MongoDB. При первом запуске нужен интернет (около 26 МБ).');
    try { bytes = await download(packageUrl); }
    catch (error) {
      if (error.code?.startsWith('LOCAL_RUNTIME_')) throw error;
      throw runtimeError('LOCAL_RUNTIME_NETWORK', 'Не удалось загрузить Runtime с сервера Microsoft. Проверьте доступ к интернету.', error);
    }
    if (!matches(bytes, { size: packageSize, hash: packageHash })) throw runtimeError('LOCAL_RUNTIME_PACKAGE', 'Размер или SHA256 пакета Runtime не совпадает с ожидаемым.');
    const bootstrap = path.join(temporary, 'bootstrap.cab');
    const payload = path.join(temporary, 'payload.cab');
    await fs.writeFile(bootstrap, cabinet(bytes, 479744, 195988));
    await fs.writeFile(payload, cabinet(bytes, 686152, 24939223));
    async function extract(source, entry, destination) {
      try { await expandFile(command, source, entry, destination, spawnProcess); }
      catch (error) { throw runtimeError('LOCAL_RUNTIME_EXPAND', 'Не удалось распаковать компоненты Runtime штатным expand.exe.', error); }
    }
    await extract(payload, 'a12', innerDirectory);
    const inner = path.join(innerDirectory, 'a12');
    const innerBytes = await fs.readFile(inner);
    if (innerBytes.length !== 987836) throw runtimeError('LOCAL_RUNTIME_PACKAGE', 'Неверный размер вложенного CAB Runtime.');
    cabinet(innerBytes, 0, 987836, 977468);
    for (const file of files) {
      const destination = file.target.startsWith('bin/') ? dllDirectory : licenseDirectory;
      await extract(destination === dllDirectory ? inner : bootstrap, file.entry, destination);
      const extracted = await fs.readFile(path.join(destination, file.entry));
      if (!matches(extracted, file)) throw runtimeError('LOCAL_RUNTIME_FILES', 'Размер или SHA256 извлечённого файла Runtime не совпадает: ' + path.basename(file.target));
      await fs.writeFile(path.join(stage, file.target), extracted);
    }
    const bin = path.join(root, 'bin');
    await fs.mkdir(bin, { recursive: true });
    await checkDirectory(bin);
    for (const file of files) await checkFile(path.join(root, file.target), file);
    for (const file of files) await fs.rename(path.join(stage, file.target), path.join(root, file.target));
    return { downloaded: true };
  } catch (error) {
    if (error.code?.startsWith('LOCAL_RUNTIME_')) throw error;
    throw runtimeError('LOCAL_RUNTIME_FILES', 'Не удалось подготовить файлы Runtime. Проверьте право записи в папку приложения.', error);
  } finally {
    if (temporary) {
      inside(root, temporary);
      try {
        await checkDirectory(temporary);
        await fs.rm(temporary, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      } catch (error) {
        if (error.code !== 'ENOENT') throw runtimeError('LOCAL_RUNTIME_CLEANUP', 'Не удалось очистить временные файлы подготовки Runtime.', error);
      }
    }
  }
}
