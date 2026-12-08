import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, lstat, statfs, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';

import { cacheDirectoryBytes } from './cacheMaintenance.js';
import { getNamedCacheFileName, CACHE_LIMIT_BYTES } from '../../common/cloud/mediaCache.js';

async function findReusableSource(root: string, prefix: string, fileName: string, size: number, md5: string, signal?: AbortSignal) {
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    signal?.throwIfAborted();
    if (!entry.isDirectory() || entry.isSymbolicLink() || !entry.name.startsWith(prefix)) continue;
    const path = join(root, entry.name, fileName);
    try {
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink() || info.size !== size) continue;
      const hash = createHash('md5');
      const stream = createReadStream(path, { signal });
      for await (const chunk of stream) hash.update(chunk);
      if (hash.digest('hex') === md5.toLowerCase()) return path;
    } catch {
      signal?.throwIfAborted();
      // An unreadable or changed entry is never reused or deleted here.
    }
  }
  return undefined;
}

export function isUserDownloadCancellation(error: unknown, signal: AbortSignal) {
  return signal.aborted && error instanceof Error && error.name === 'AbortError';
}

export default async function cacheMedia({ root, name, size, md5, fileId, response, signal, onProgress, limitBytes = CACHE_LIMIT_BYTES }: {
  root: string,
  name: string,
  size: number,
  md5?: string | undefined,
  fileId?: string,
  limitBytes?: number,
  response: () => Promise<Response>,
  signal?: AbortSignal,
  onProgress?: (received: number, total: number) => void,
}) {
  signal?.throwIfAborted();
  await mkdir(root, { recursive: true });
  const rootInfo = await lstat(root);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) throw new Error('Invalid cloud cache directory.');
  if (!Number.isSafeInteger(size) || size <= 0 || size > limitBytes) throw new Error('Invalid or oversized cloud video.');
  const fileName = getNamedCacheFileName(name);
  const canReuse = fileId != null && md5 != null && /^[a-f0-9]{32}$/i.test(md5);
  const key = createHash('sha256').update(JSON.stringify([fileId, md5, size, name])).digest('hex');
  const nameHash = createHash('sha256').update(fileName).digest('hex').slice(0, 16);
  const prefix = `media-v3-${key}-${nameHash}-`;
  if (canReuse) {
    const existing = await findReusableSource(root, prefix, fileName, size, md5, signal);
    signal?.throwIfAborted();
    if (existing) {
      onProgress?.(size, size);
      return existing;
    }
  }
  if (await cacheDirectoryBytes(root) + size > limitBytes) throw new Error('CloudCut cache limit reached. Free space in the cache folder after closing media.');
  const disk = await statfs(root);
  if (disk.bavail * disk.bsize < size + 1024 ** 3) throw new Error('Not enough free disk space for the cloud video.');
  const directory = await mkdtemp(join(root, prefix));
  const destination = join(directory, fileName);
  const temporary = join(directory, 'download.part');
  let received = 0;
  const hash = createHash('md5');
  try {
    signal?.throwIfAborted();
    onProgress?.(0, size);
    const res = await response();
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw new Error(`Google Drive download failed (${res.status}).`);
    }
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        received += chunk.length;
        if (received > size) {
          callback(new Error('Cloud video exceeds its expected size.'));
          return;
        }
        hash.update(chunk);
        onProgress?.(received, size);
        callback(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(res.body), limiter, createWriteStream(temporary, { flags: 'wx' }), { signal });
    signal?.throwIfAborted();
    if (received !== size || (md5 && hash.digest('hex') !== md5.toLowerCase())) throw new Error('Cloud video download failed integrity verification.');
    await rename(temporary, destination);
    return destination;
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
