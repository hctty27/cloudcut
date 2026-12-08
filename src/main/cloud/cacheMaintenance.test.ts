// eslint-disable-next-line import-js/no-extraneous-dependencies
import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

import { pruneCache } from './cacheMaintenance.js';

const roots: string[] = [];

async function createRoot() {
  const root = await mkdtemp(join(tmpdir(), 'cloudcut-prune-test-'));
  roots.push(root);
  return root;
}

async function makeEntry(root: string, suffix: string, timestamp: number) {
  const dir = join(root, `media-v2-${'a'.repeat(64)}-${suffix}`);
  await mkdir(dir);
  const path = join(dir, 'source.mp4');
  await writeFile(path, 'video');
  await utimes(path, timestamp, timestamp);
  return { dir, path };
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('cloud cache startup maintenance', () => {
  it('evicts the oldest eligible source first', async () => {
    const root = await createRoot();
    const old = await makeEntry(root, 'old123', 100);
    const recent = await makeEntry(root, 'new123', 200);
    const result = await pruneCache(root, 5);
    expect(result).toStrictEqual({ removed: 1, remainingBytes: 5 });
    await expect(readdir(old.dir)).rejects.toThrow(/ENOENT/);
    await expect(readFile(recent.path, 'utf8')).resolves.toBe('video');
  });

  it('cleans only named v3 files whose names match their cache directory', async () => {
    const root = await createRoot();
    const name = 'DJI_001.mp4';
    const hash = createHash('sha256').update(name).digest('hex').slice(0, 16);
    const dir = join(root, `media-v3-${'a'.repeat(64)}-${hash}-abc123`);
    await mkdir(dir);
    const path = join(dir, name);
    await writeFile(path, 'video');
    const other = join(root, `media-v3-${'a'.repeat(64)}-${hash}-def456`, 'other.mp4');
    await mkdir(dirname(other));
    await writeFile(other, 'other');
    const result = await pruneCache(root, 0);
    expect(result.removed).toBe(1);
    await expect(readFile(other, 'utf8')).resolves.toBe('other');
    await expect(readFile(path, 'utf8')).rejects.toThrow(/ENOENT/);
  });

  it('keeps legacy entries and directories containing other files', async () => {
    const root = await createRoot();
    const managed = await makeEntry(root, 'new123', 100);
    await writeFile(join(managed.dir, 'project.llc'), 'project');
    const legacy = join(root, 'media-legacy');
    await mkdir(legacy);
    await writeFile(join(legacy, 'source.mp4'), 'legacy');
    const result = await pruneCache(root, 0);
    expect(result.removed).toBe(0);
    await expect(readFile(managed.path, 'utf8')).resolves.toBe('video');
    await expect(readFile(join(legacy, 'source.mp4'), 'utf8')).resolves.toBe('legacy');
  });
});
