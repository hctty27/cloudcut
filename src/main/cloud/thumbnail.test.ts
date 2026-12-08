// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { fetchDriveThumbnail, isAllowedThumbnailUrl } from './thumbnail.js';

describe('Drive thumbnail safety', () => {
  it('only permits HTTPS Google image hosts', () => {
    expect(isAllowedThumbnailUrl('https://lh3.googleusercontent.com/image')).toBe(true);
    expect(isAllowedThumbnailUrl('https://googleusercontent.com.evil.example/image')).toBe(false);
    expect(isAllowedThumbnailUrl('https://user@lh3.googleusercontent.com/image')).toBe(false);
    expect(isAllowedThumbnailUrl('http://lh3.googleusercontent.com/image')).toBe(false);
  });
  it('rejects non-image and oversized payloads', async () => {
    const link = 'https://lh3.googleusercontent.com/image';
    await expect(fetchDriveThumbnail(link, 'test', async () => new Response('bad', { headers: { 'content-type': 'image/svg+xml' } }))).resolves.toBeUndefined();
    await expect(fetchDriveThumbnail(link, 'test', async () => new Response(new Uint8Array(513 * 1024), { headers: { 'content-type': 'image/png' } }))).resolves.toBeUndefined();
  });
  it('returns a bounded data URL and refuses redirects', async () => {
    const link = 'https://lh3.googleusercontent.com/image';
    await expect(fetchDriveThumbnail(link, 'test', async (_url, init) => {
      expect(init?.redirect).toBe('error');
      return new Response('abc', { headers: { 'content-type': 'image/png' } });
    })).resolves.toBe('data:image/png;base64,YWJj');
  });
});
