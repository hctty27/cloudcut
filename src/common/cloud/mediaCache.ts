export const CACHE_LIMIT_BYTES = 10 * 1024 ** 3;

export function getCacheFileName(name: string) {
  // Fixed basename avoids Windows reserved names, path traversal and collisions.
  const extension = /\.[a-z0-9]{1,10}$/i.exec(name)?.[0];
  return `source${extension ?? '.mp4'}`;
}
