// eslint-disable-next-line import-js/no-extraneous-dependencies
import { safeStorage } from 'electron';
import { randomBytes } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';

import * as configStore from '../configStore.js';
import { validateUploadSession } from './driveUploadProtocol.js';

const pendingSchema = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  mimeType: z.string().regex(/^video\/[a-z0-9.+-]+$/i),
  fileId: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  accountId: z.string().min(1),
  clientId: z.string().min(1),
  parentId: z.string().min(1),
  session: z.string(),
  size: z.number().int().positive(),
  mtimeMs: z.number(),
  md5: z.string().regex(/^[a-f0-9]{32}$/).optional(),
}).strict();

export type PendingUpload = z.infer<typeof pendingSchema>;

function pendingPath() {
  return join(dirname(configStore.getConfigPath()), 'cloudcut-pending-upload.bin');
}

function missing(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

export async function readPendingUpload(): Promise<PendingUpload | undefined> {
  let data: Buffer;
  try {
    data = await readFile(pendingPath());
  } catch (error) {
    if (missing(error)) return undefined;
    throw error;
  }
  if (!(await safeStorage.isAsyncEncryptionAvailable()) || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) throw new Error('Secure upload storage unavailable.');
  const decrypted = await safeStorage.decryptStringAsync(data);
  const pending = pendingSchema.parse(JSON.parse(decrypted.result) as unknown);
  validateUploadSession(pending.session);
  return pending;
}

export async function savePendingUpload(value: PendingUpload) {
  if (!(await safeStorage.isAsyncEncryptionAvailable()) || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) throw new Error('Secure upload storage unavailable.');
  validateUploadSession(value.session);
  const path = pendingPath();
  const temporary = `${path}.tmp-${randomBytes(8).toString('hex')}`;
  const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(pendingSchema.parse(value)));
  try {
    await writeFile(temporary, encrypted, { mode: 0o600, flag: 'wx' });
    await rename(temporary, path);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
}

export async function clearPendingUpload() {
  await unlink(pendingPath()).catch((error: unknown) => {
    if (!missing(error)) throw error;
  });
}
