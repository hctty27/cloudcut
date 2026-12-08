export const CACHE_DIRECTORY = 'cloudcut-media-cache';
export const EXPORT_DIRECTORY = 'cloudcut-media-exports';

export function isManagedCacheSource(parentName: string, directoryName: string, fileName: string) {
  return parentName === CACHE_DIRECTORY && /^media-v2-[a-f0-9]{64}-[a-zA-Z0-9]{6}$/.test(directoryName) && /^source\.[a-z0-9]{1,10}$/i.test(fileName);
}

export const CACHE_LIMIT_BYTES = 10 * 1024 ** 3;

export function getCacheFileName(name: string) {
  // Fixed basename avoids Windows reserved names, path traversal and collisions.
  const extension = /\.[a-z0-9]{1,10}$/i.exec(name)?.[0];
  return `source${extension ?? '.mp4'}`;
}
