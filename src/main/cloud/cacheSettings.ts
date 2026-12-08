import { lstat, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';

import * as configStore from '../configStore.js';
import { CACHE_DIRECTORY } from '../../common/cloud/mediaCache.js';
import { cacheDirectoryBytes, pruneCache } from './cacheMaintenance.js';

const preferencesSchema = z.object({
  limitGiB: z.number().int().min(1).max(1024),
  autoTrim: z.boolean(),
  clearOnLaunch: z.boolean(),
}).strict();

function preferences() {
  return preferencesSchema.parse({
    limitGiB: configStore.get('cloudCacheLimitGiB'),
    autoTrim: configStore.get('cloudCacheAutoTrim'),
    clearOnLaunch: configStore.get('cloudCacheClearOnLaunch'),
  });
}

async function rootDirectory() {
  const root = join(dirname(configStore.getConfigPath()), CACHE_DIRECTORY);
  await mkdir(root, { recursive: true });
  const info = await lstat(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Invalid cloud cache directory.');
  return root;
}

export async function getCloudCacheSettings() {
  return { ...preferences(), usedBytes: await cacheDirectoryBytes(await rootDirectory()) };
}

export async function setCloudCacheSettings(value: unknown) {
  const next = preferencesSchema.parse(value);
  configStore.set('cloudCacheLimitGiB', next.limitGiB);
  configStore.set('cloudCacheAutoTrim', next.autoTrim);
  configStore.set('cloudCacheClearOnLaunch', next.clearOnLaunch);
  return getCloudCacheSettings();
}

export async function maintainCloudCacheAtStartup() {
  const { limitGiB, autoTrim, clearOnLaunch } = preferences();
  if (!autoTrim && !clearOnLaunch) return;
  await pruneCache(await rootDirectory(), clearOnLaunch ? 0 : limitGiB * 1024 ** 3);
  if (clearOnLaunch) configStore.set('cloudCacheClearOnLaunch', false);
}
