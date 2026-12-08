import { z } from 'zod';

import { validateUploadSession } from './driveUploadProtocol.js';

export const pendingSchema = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  mimeType: z.string().regex(/^video\/[a-z0-9.+-]+$/i),
  fileId: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  accountId: z.string().min(1),
  clientId: z.string().min(1),
  parentId: z.string().regex(/^[a-zA-Z0-9_-]{1,1024}$/),
  session: z.string().optional(),
  size: z.number().int().positive(),
  mtimeMs: z.number(),
  md5: z.string().regex(/^[a-f0-9]{32}$/).optional(),
}).strict();

export type PendingUpload = z.infer<typeof pendingSchema>;

const historySchema = z.object({
  fileId: z.string(),
  name: z.string(),
  size: z.number().int().positive(),
  parentId: z.string(),
  accountId: z.string(),
  completedAt: z.number(),
}).strict();

const ledgerSchema = z.object({
  version: z.literal(1),
  pending: z.array(pendingSchema).max(100),
  history: z.array(historySchema).max(100),
}).strict();

export type UploadLedger = z.infer<typeof ledgerSchema>;

export function parseUploadLedger(value: unknown): UploadLedger {
  const legacy = pendingSchema.safeParse(value);
  const ledger = legacy.success ? { version: 1 as const, pending: [legacy.data], history: [] } : ledgerSchema.parse(value);
  const ids = new Set<string>();
  for (const item of ledger.pending) {
    if (item.session) validateUploadSession(item.session);
    if (ids.has(item.fileId)) throw new Error('Duplicate pending upload ID.');
    ids.add(item.fileId);
  }
  return ledger;
}

export function completeUpload(ledger: UploadLedger, fileId: string, completedAt: number): UploadLedger {
  const [first] = ledger.pending;
  if (!first || first.fileId !== fileId) throw new Error('Unexpected upload completion.');
  const { name, size, parentId, accountId } = first;
  return { version: 1, pending: ledger.pending.slice(1), history: [{ fileId, name, size, parentId, accountId, completedAt }, ...ledger.history].slice(0, 100) };
}
