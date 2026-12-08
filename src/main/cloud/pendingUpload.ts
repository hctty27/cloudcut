// eslint-disable-next-line import-js/no-extraneous-dependencies
import { safeStorage } from 'electron';
import { randomBytes } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import * as configStore from '../configStore.js';
import { parseUploadLedger } from './uploadLedger.js';
import type { UploadLedger } from './uploadLedger.js';

function pendingPath() {
  return join(dirname(configStore.getConfigPath()), 'cloudcut-pending-upload.bin');
}

async function requireSecureStorage() {
  if (!(await safeStorage.isAsyncEncryptionAvailable()) || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) throw new Error('Secure upload storage unavailable.');
}

export async function readUploadLedger(): Promise<UploadLedger> {
  let data: Buffer;
  try {
    data = await readFile(pendingPath());
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return { version: 1, pending: [], history: [] };
    throw error;
  }
  await requireSecureStorage();
  const decrypted = await safeStorage.decryptStringAsync(data);
  return parseUploadLedger(JSON.parse(decrypted.result) as unknown);
}

export async function saveUploadLedger(value: UploadLedger) {
  await requireSecureStorage();
  const path = pendingPath();
  const temporary = `${path}.tmp-${randomBytes(8).toString('hex')}`;
  const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(parseUploadLedger(value)));
  try {
    await writeFile(temporary, encrypted, { mode: 0o600, flag: 'wx' });
    await rename(temporary, path);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
}
