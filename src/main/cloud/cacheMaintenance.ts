import { lstat, readdir, rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import { CACHE_DIRECTORY, isManagedCacheSource } from '../../common/cloud/mediaCache.js';

export async function cacheDirectoryBytes(path: string): Promise<number> {
  const entries = await readdir(path, { withFileTypes: true });
  let size = 0;
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const child = join(path, entry.name);
    size += entry.isDirectory() ? await cacheDirectoryBytes(child) : (await lstat(child)).size;
  }
  return size;
}

export async function pruneCache(root: string, targetBytes: number) {
  const info = await lstat(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Invalid cloud cache directory.');
  let remainingBytes = await cacheDirectoryBytes(root);
  let removed = 0;
  const entries = await readdir(root, { withFileTypes: true });
  const candidates: { directory: string, name: string, size: number, timestamp: number }[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    const directory = join(root, entry.name);
    const children = await readdir(directory, { withFileTypes: true });
    const [child] = children;
    if (children.length !== 1 || !child?.isFile() || child.isSymbolicLink() || !isManagedCacheSource(CACHE_DIRECTORY, entry.name, child.name)) continue;
    if (entry.name.startsWith('media-v3-') && entry.name.split('-', 4)[3] !== createHash('sha256').update(child.name).digest('hex').slice(0, 16)) continue;
    const source = await lstat(join(directory, child.name));
    if (!source.isFile() || source.isSymbolicLink()) continue;
    candidates.push({ directory, name: child.name, size: source.size, timestamp: Math.max(source.mtimeMs, source.atimeMs) });
  }
  candidates.sort((a, b) => a.timestamp - b.timestamp);
  for (const candidate of candidates) {
    if (remainingBytes <= targetBytes) break;
    // Never recursively delete a directory or follow a symbolic link.
    const directory = await lstat(candidate.directory);
    if (!directory.isDirectory() || directory.isSymbolicLink()) continue;
    const children = await readdir(candidate.directory, { withFileTypes: true });
    if (children.length !== 1 || children[0]?.name !== candidate.name || !children[0].isFile()) continue;
    const path = join(candidate.directory, candidate.name);
    const source = await lstat(path);
    if (!source.isFile() || source.isSymbolicLink() || source.size !== candidate.size) continue;
    await unlink(path);
    remainingBytes -= candidate.size;
    removed += 1;
    await rmdir(candidate.directory).catch(() => undefined);
  }
  return { removed, remainingBytes };
}
