// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { CACHE_LIMIT_BYTES, getCacheFileName, isManagedCacheSource } from './mediaCache.js';

describe('cloud media cache', () => {
  it('preserves valid extensions and never trusts cloud filenames as paths', () => {
    expect(getCacheFileName('video.MOV')).toBe('source.MOV');
    expect(getCacheFileName('../CON.mp4')).toBe('source.mp4');
    expect(getCacheFileName('nested/file')).toBe('source.mp4');
    expect(getCacheFileName('video.')).toBe('source.mp4');
  });

  it('recognizes only the managed source layout', () => {
    const directory = `media-v2-${'a'.repeat(64)}-abc123`;
    expect(isManagedCacheSource('cloudcut-media-cache', directory, 'source.mp4')).toBe(true);
    expect(isManagedCacheSource('cloudcut-media-cache', directory, 'source-cut.mp4')).toBe(false);
    expect(isManagedCacheSource('other', directory, 'source.mp4')).toBe(false);
  });

  it('has a bounded cache budget', () => {
    expect(CACHE_LIMIT_BYTES).toBe(10 * 1024 ** 3);
  });
});
