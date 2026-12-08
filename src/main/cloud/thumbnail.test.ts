// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { fetchDriveThumbnail, isAllowedThumbnailUrl, resolveDriveThumbnail } from './thumbnail.js';

describe('Drive thumbnail safety', () => {
  it('only permits HTTPS Google image hosts', () => {
    expect(isAllowedThumbnailUrl('https://lh3.googleusercontent.com/image')).toBe(true);
    expect(isAllowedThumbnailUrl('https://googleusercontent.com.evil.example/image')).toBe(false);
    expect(isAllowedThumbnailUrl('https://user@lh3.googleusercontent.com/image')).toBe(false);
    // eslint-disable-next-line unicorn-js/prefer-https -- Verify that unencrypted URLs are rejected.
    expect(isAllowedThumbnailUrl('http://lh3.googleusercontent.com/image')).toBe(false);
  });
  it('reuses a working list hint and refreshes only on failure', async () => {
    const neverRefresh = async () => { throw new Error('Unexpected metadata request'); };
    await expect(resolveDriveThumbnail('old', async () => 'cached-image', neverRefresh)).resolves.toBe('cached-image');
    await expect(resolveDriveThumbnail('old', async (link) => (link === 'new' ? 'fresh-image' : undefined), async () => 'new')).resolves.toBe('fresh-image');
    await expect(resolveDriveThumbnail('old', async (link) => {
      if (link === 'old') throw new Error('Expired');
      return 'fresh-image';
    }, async () => 'new')).resolves.toBe('fresh-image');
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
