// eslint-disable-next-line import-js/no-extraneous-dependencies
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import cacheMedia from './mediaCache.js';

const roots: string[] = [];

async function createRoot() {
  const root = await mkdtemp(join(tmpdir(), 'cloudcut-test-'));
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('streamed local cache', () => {
  it('writes a verified video without retaining partial files', async () => {
    const root = await createRoot();
    const body = 'video bytes';
    const md5 = createHash('md5').update(body).digest('hex');
    const file = await cacheMedia({ root, name: 'video.mp4', size: body.length, md5, response: async () => new Response(body) });
    await expect(readFile(file, 'utf8')).resolves.toBe(body);
  });

  it('removes partial data on size mismatch', async () => {
    const root = await createRoot();
    await expect(cacheMedia({ root, name: 'video.mp4', size: 10, response: async () => new Response('short') })).rejects.toThrow(/integrity/);
    await expect(readdir(root)).resolves.toStrictEqual([]);
  });

  it('reports received bytes and total size', async () => {
    const root = await createRoot();
    const updates: number[] = [];
    await cacheMedia({ root, name: 'video.mp4', size: 3, response: async () => new Response('abc'), onProgress: (received) => { updates.push(received); } });
    expect(updates).toStrictEqual([0, 3]);
  });

  it('cleans partial data after cancellation', async () => {
    const root = await createRoot();
    const controller = new AbortController();
    await expect(cacheMedia({ root, name: 'video.mp4', size: 3, signal: controller.signal, response: async () => new Response('abc'), onProgress: (received) => { if (received > 0) controller.abort(); } })).rejects.toThrow(/abort/i);
    await expect(readdir(root)).resolves.toStrictEqual([]);
  });

  it('rejects excess bytes and cleans up', async () => {
    const root = await createRoot();
    await expect(cacheMedia({ root, name: 'video.mp4', size: 1, response: async () => new Response('too long') })).rejects.toThrow(/expected size/);
    await expect(readdir(root)).resolves.toStrictEqual([]);
  });
});
