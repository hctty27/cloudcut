// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { completeUpload, parseUploadLedger } from './uploadLedger.js';

const first = { path: 'clip.mp4', name: 'clip.mp4', mimeType: 'video/mp4', fileId: 'first-id', accountId: 'account', clientId: 'client', parentId: 'root', size: 6, mtimeMs: 123 };
const second = { ...first, fileId: 'second-id', name: 'second.mp4', path: 'second.mp4' };
const session = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test';

describe('durable upload ledger', () => {
  it('migrates an old single-file recovery record', () => {
    const legacy = { ...first, session };
    expect(parseUploadLedger(legacy)).toStrictEqual({ version: 1, pending: [legacy], history: [] });
  });

  it('advances the queue and records completion in the same state', () => {
    const ledger = parseUploadLedger({ version: 1, pending: [first, second], history: [] });
    const next = completeUpload(ledger, first.fileId, 456);
    expect(next.pending).toStrictEqual([second]);
    expect(next.history).toStrictEqual([{ fileId: first.fileId, name: first.name, size: first.size, parentId: first.parentId, accountId: first.accountId, completedAt: 456 }]);
    expect(parseUploadLedger(structuredClone(next))).toStrictEqual(next);
    expect(completeUpload(next, second.fileId, 789).pending).toStrictEqual([]);
    expect(() => completeUpload(next, first.fileId, 789)).toThrow(/Unexpected/);
  });

  it('rejects duplicated IDs and unsafe session URLs', () => {
    expect(() => parseUploadLedger({ version: 1, pending: [first, first], history: [] })).toThrow(/Duplicate/);
    expect(() => parseUploadLedger({ ...first, session: 'https://example.com' })).toThrow(/Invalid/);
  });
});
