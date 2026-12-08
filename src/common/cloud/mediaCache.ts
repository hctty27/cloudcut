export const CACHE_DIRECTORY = 'cloudcut-media-cache';
export const EXPORT_DIRECTORY = 'cloudcut-media-exports';

export function getCacheFileName(name: string) {
  // Fixed basename avoids Windows reserved names, path traversal and collisions.
  const extension = /\.[a-z0-9]{1,10}$/i.exec(name)?.[0];
  return `source${extension ?? '.mp4'}`;
}

export function getNamedCacheFileName(name: string) {
  const extension = /\.[a-z0-9]{1,10}$/i.exec(name)?.[0];
  if (!extension || /[/\\]/.test(name)) return getCacheFileName(name);
  // Keep safe original names, with a conservative length limit for Windows.
  // eslint-disable-next-line no-control-regex
  const stem = name.slice(0, -extension.length).replaceAll(/[<>:"|?*\u{0}-\u{1F}]/gu, '_').slice(0, 60).replaceAll(/^[. ]+|[. ]+$/g, '');
  if (!stem || /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem) || /^download\.part$/i.test(stem + extension)) return getCacheFileName(name);
  return stem + extension;
}

export function isManagedCacheSource(parentName: string, directoryName: string, fileName: string) {
  if (parentName !== CACHE_DIRECTORY && parentName !== 'Cache') return false;
  if (/^media-v2-[a-f0-9]{64}-[a-zA-Z0-9]{6}$/.test(directoryName)) return /^source\.[a-z0-9]{1,10}$/i.test(fileName);
  return /^media-v3-[a-f0-9]{64}-[a-f0-9]{16}-[a-zA-Z0-9]{6}$/.test(directoryName) && getNamedCacheFileName(fileName) === fileName;
}

export const CACHE_LIMIT_BYTES = 10 * 1024 ** 3;
