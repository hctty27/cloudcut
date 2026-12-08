// eslint-disable-next-line import-js/no-extraneous-dependencies
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import ThumbnailCache from './thumbnailCache.js';

const roots: string[] = [];
const key = 'a'.repeat(64);
const image = 'data:image/png;base64,YWJj';
const encrypt = async (value: string) => Buffer.from(value, 'utf8');
const decrypt = async (value: Buffer) => value.toString('utf8');

async function createRoot() {
  const root = await mkdtemp(join(tmpdir(), 'cloudcut-thumbnail-test-'));
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('thumbnail cache', () => {
  it('reuses a valid disk entry in a new cache instance', async () => {
    const root = await createRoot();
    await new ThumbnailCache().put(root, key, image, encrypt);
    await expect(new ThumbnailCache().get(root, key, decrypt)).resolves.toBe(image);
    await expect(new ThumbnailCache().get(root, 'b'.repeat(64), decrypt)).resolves.toBeUndefined();
  });

  it('rejects expired entries and invalid image payloads', async () => {
    const root = await createRoot();
    const cache = new ThumbnailCache();
    await cache.put(root, key, image, encrypt);
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await utimes(join(root, `${key}.thumb`), old, old);
    await expect(new ThumbnailCache().get(root, key, decrypt)).resolves.toBeUndefined();
    await cache.put(root, 'b'.repeat(64), 'data:image/svg+xml;base64,YWJj', encrypt);
    await expect(readFile(join(root, `${'b'.repeat(64)}.thumb`))).rejects.toThrow(/ENOENT/);
  });
});
