import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, lstat, statfs, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';

import { isDriveRegularFile } from '../../common/cloud/googleDrive.js';
import { cacheDirectoryBytes } from './cacheMaintenance.js';
import { getNamedCacheFileName, CACHE_LIMIT_BYTES } from '../../common/cloud/mediaCache.js';

function cacheSourceIdentity({ fileId, md5, size, name }: { fileId?: string | undefined, md5?: string | undefined, size: number, name: string }) {
  const fileName = getNamedCacheFileName(name);
  const key = createHash('sha256').update(JSON.stringify([fileId, md5, size, name])).digest('hex');
  const nameHash = createHash('sha256').update(fileName).digest('hex').slice(0, 16);
  return { fileName, prefix: `media-v3-${key}-${nameHash}-` };
}

async function hasCacheCandidate(root: string, directories: string[], fileName: string, size: number) {
  for (const directory of directories) {
    try {
      const dirInfo = await lstat(join(root, directory));
      if (!dirInfo.isDirectory() || dirInfo.isSymbolicLink()) continue;
      const source = await lstat(join(root, directory, fileName));
      if (source.isFile() && !source.isSymbolicLink() && source.size === size) return true;
    } catch {
      // A disappeared candidate is not reusable.
    }
  }
  return false;
}

// A metadata-only hint. Actual reuse always rechecks the complete content hash.
export async function getCacheCandidateIds(root: string, files: { id: string, name: string, mimeType: string, size?: string | undefined, md5Checksum?: string | undefined }[]) {
  const matches = new Set<string>();
  try {
    const info = await lstat(root);
    if (!info.isDirectory() || info.isSymbolicLink()) return matches;
    const entries = await readdir(root, { withFileTypes: true });
    const directories = new Map<string, string[]>();
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const prefix = /^media-v3-[a-f0-9]{64}-[a-f0-9]{16}-/.exec(entry.name)?.[0];
      if (!prefix) continue;
      const names = directories.get(prefix) ?? [];
      names.push(entry.name);
      directories.set(prefix, names);
    }
    for (const file of files) {
      const size = Number(file.size);
      if (!isDriveRegularFile(file) || !file.md5Checksum || !/^[a-f0-9]{32}$/i.test(file.md5Checksum) || !Number.isSafeInteger(size) || size <= 0) continue;
      const { fileName, prefix } = cacheSourceIdentity({ fileId: file.id, md5: file.md5Checksum, size, name: file.name });
      const candidateDirectories = directories.get(prefix) ?? [];
      if (await hasCacheCandidate(root, candidateDirectories, fileName, size)) matches.add(file.id);
    }
  } catch {
    // Cache hints must never block browsing (e.g. missing or unreadable cache).
  }
  return matches;
}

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
  const { fileName, prefix } = cacheSourceIdentity({ fileId, md5, size, name });
  const canReuse = fileId != null && md5 != null && /^[a-f0-9]{32}$/i.test(md5);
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
