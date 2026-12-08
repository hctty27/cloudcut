// eslint-disable-next-line import-js/no-extraneous-dependencies
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createHash } from 'node:crypto';

import cacheMedia, { getCacheCandidateIds, isUserDownloadCancellation } from './mediaCache.js';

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
  it('distinguishes user cancellation from timeouts and real failures', () => {
    const controller = new AbortController();
    const abort = new DOMException('Aborted', 'AbortError');
    expect(isUserDownloadCancellation(abort, controller.signal)).toBe(false);
    controller.abort();
    expect(isUserDownloadCancellation(abort, controller.signal)).toBe(true);
    expect(isUserDownloadCancellation(new DOMException('Timed out', 'TimeoutError'), controller.signal)).toBe(false);
    expect(isUserDownloadCancellation(new Error('Disk cleanup failed'), controller.signal)).toBe(false);
  });

  it('writes a verified video without retaining partial files', async () => {
    const root = await createRoot();
    const body = 'video bytes';
    const md5 = createHash('md5').update(body).digest('hex');
    const file = await cacheMedia({ root, name: 'video.mp4', size: body.length, md5, response: async () => new Response(body) });
    expect(basename(file)).toBe('video.mp4');
    await expect(readFile(file, 'utf8')).resolves.toBe(body);
  });

  it('reuses verified content for the same Drive file and avoids another request', async () => {
    const root = await createRoot();
    const body = 'abc';
    const md5 = createHash('md5').update(body).digest('hex');
    const input = { root, fileId: 'file-1', name: 'video.mp4', size: body.length, md5 };
    const first = await cacheMedia({ ...input, response: async () => new Response(body) });
    const second = await cacheMedia({ ...input, response: async () => { throw new Error('Unexpected network request'); } });
    expect(second).toBe(first);
    await writeFile(first, 'xyz');
    const third = await cacheMedia({ ...input, response: async () => new Response(body) });
    expect(third).not.toBe(first);
    await expect(readFile(third, 'utf8')).resolves.toBe(body);
    await expect(readFile(first, 'utf8')).resolves.toBe('xyz');
  });

  it('identifies local cache candidates after restart without treating them as verified', async () => {
    const root = await createRoot();
    const body = 'abc';
    const md5 = createHash('md5').update(body).digest('hex');
    const input = { root, fileId: 'file-1', name: 'video.mp4', size: body.length, md5 };
    const path = await cacheMedia({ ...input, response: async () => new Response(body) });
    const file = { id: 'file-1', name: 'video.mp4', mimeType: 'video/mp4', size: '3', md5Checksum: md5 };
    await expect(getCacheCandidateIds(root, [file, { ...file, id: 'other' }])).resolves.toStrictEqual(new Set(['file-1']));
    await writeFile(path, 'xyz');
    await expect(getCacheCandidateIds(root, [file])).resolves.toStrictEqual(new Set(['file-1']));
    const verified = await cacheMedia({ ...input, response: async () => new Response(body) });
    expect(verified).not.toBe(path);
    await writeFile(path, 'longer');
    await rm(verified);
    await expect(getCacheCandidateIds(root, [file])).resolves.toStrictEqual(new Set());
  });

  it('enforces the configured cache capacity before requesting data', async () => {
    const root = await createRoot();
    const response = async () => { throw new Error('Unexpected request'); };
    await expect(cacheMedia({ root, name: 'video.mp4', size: 3, limitBytes: 2, response })).rejects.toThrow(/oversized/);
    await cacheMedia({ root, name: 'video.mp4', size: 3, limitBytes: 5, response: async () => new Response('abc') });
    await expect(cacheMedia({ root, name: 'video.mp4', size: 3, limitBytes: 5, response })).rejects.toThrow(/cache limit/);
  });

  it('does not reuse data without a checksum', async () => {
    const root = await createRoot();
    const input = { root, fileId: 'file-1', name: 'video.mp4', size: 3, response: async () => new Response('abc') };
    const first = await cacheMedia(input);
    const second = await cacheMedia(input);
    expect(second).not.toBe(first);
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
