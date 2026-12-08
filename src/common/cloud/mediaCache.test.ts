// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { CACHE_LIMIT_BYTES, getCacheFileName } from './mediaCache.js';

describe('cloud media cache', () => {
  it('preserves valid extensions and never trusts cloud filenames as paths', () => {
    expect(getCacheFileName('video.MOV')).toBe('source.MOV');
    expect(getCacheFileName('../CON.mp4')).toBe('source.mp4');
    expect(getCacheFileName('nested/file')).toBe('source.mp4');
    expect(getCacheFileName('video.')).toBe('source.mp4');
  });

  it('has a bounded cache budget', () => {
    expect(CACHE_LIMIT_BYTES).toBe(10 * 1024 ** 3);
  });
});
