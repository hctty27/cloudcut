// eslint-disable-next-line import-js/no-extraneous-dependencies
import { app } from 'electron';
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import * as configStore from '../configStore.js';
import { CACHE_DIRECTORY, EXPORT_DIRECTORY, isManagedCacheSource } from '../../common/cloud/mediaCache.js';

let mediaRoot: string | undefined;

export function getCloudMediaRoot() {
  mediaRoot ??= process.platform === 'win32' && existsSync('D:\\') ? String.raw`D:\CloudCut` : join(app.getPath('videos'), 'CloudCut');
  return mediaRoot;
}

export function getCloudCacheRoot() {
  return join(getCloudMediaRoot(), 'Cache');
}

export function getManagedCloudExportDirectory(sourcePath: string) {
  const directory = dirname(sourcePath);
  const parent = dirname(directory);
  if (!isManagedCacheSource(basename(parent), basename(directory), basename(sourcePath))) return undefined;
  if (parent === getCloudCacheRoot()) return join(getCloudMediaRoot(), 'Exports', basename(directory));
  const legacy = dirname(configStore.getConfigPath());
  if (parent === join(legacy, CACHE_DIRECTORY)) return join(legacy, EXPORT_DIRECTORY, basename(directory));
  return undefined;
}
