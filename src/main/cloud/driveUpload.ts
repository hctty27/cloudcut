import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';

import { DRIVE_UPLOAD_ENDPOINT, UPLOAD_CHUNK_BYTES, getCommittedBytes, validateUploadSession } from './driveUploadProtocol.js';

const resultSchema = z.object({ id: z.string(), name: z.string(), size: z.string(), md5Checksum: z.string().optional() });

type RequestUpload = (url: string, init: RequestInit) => Promise<Response>;

interface UploadInput {
  path: string;
  name: string;
  mimeType: string;
  fileId: string;
  parentId?: string | undefined;
  resume?: { session?: string | undefined, size: number, mtimeMs: number, md5?: string | undefined };
  onPrepared?: (checkpoint: { size: number, mtimeMs: number, md5: string }) => Promise<void>;
  onSession?: (checkpoint: { session: string, size: number, mtimeMs: number, md5: string }) => Promise<void>;
  reconcileExpired?: () => Promise<unknown>;
  request: RequestUpload;
  signal: AbortSignal;
  onProgress?: (uploaded: number, total: number) => void;
}

function isRetryable(status: number) {
  return status === 429 || status >= 500;
}

export default async function uploadDriveFile({ path, name, mimeType, fileId, parentId, resume, onPrepared, onSession, reconcileExpired, request, signal, onProgress }: UploadInput) {
  signal.throwIfAborted();
  const file = await open(path, 'r');
  try {
    const initial = await file.stat();
    const { size } = initial;
    if (!initial.isFile() || !Number.isSafeInteger(size) || size <= 0) throw new Error('Invalid upload file.');

    if (resume && (resume.size !== size || resume.mtimeMs !== initial.mtimeMs)) throw new Error('The local upload file changed.');
    const hash = createHash('md5');
    for (let offset = 0; offset < size;) {
      signal.throwIfAborted();
      const length = Math.min(UPLOAD_CHUNK_BYTES, size - offset);
      const chunk = new Uint8Array(length);
      const { bytesRead } = await file.read(chunk, 0, length, offset);
      if (bytesRead !== length) throw new Error('The local upload file changed.');
      hash.update(chunk);
      offset += length;
    }
    const md5 = hash.digest('hex');
    const hashed = await file.stat();
    if (hashed.size !== size || hashed.mtimeMs !== initial.mtimeMs || (resume?.md5 && resume.md5 !== md5)) throw new Error('The local upload file changed.');
    const validateResult = (value: unknown, requireChecksum = false) => {
      const result = resultSchema.parse(value);
      if (result.id !== fileId || Number(result.size) !== size || ((requireChecksum || result.md5Checksum) && result.md5Checksum !== md5)) throw new Error('Google Drive upload result did not match the source.');
      onProgress?.(size, size);
      return result;
    };
    const send = (url: string, init: RequestInit) => {
      signal.throwIfAborted();
      return request(url, { ...init, redirect: 'manual', signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]) });
    };
    await onPrepared?.({ size, mtimeMs: initial.mtimeMs, md5 });
    let session: string;
    if (resume?.session) {
      session = validateUploadSession(resume.session);
    } else {
      const started = await send(DRIVE_UPLOAD_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': mimeType, 'X-Upload-Content-Length': String(size) },
        body: JSON.stringify({ id: fileId, name, mimeType, ...(parentId && { parents: [parentId] }) }),
      });
      await started.body?.cancel();
      if (started.status === 409 && reconcileExpired) return validateResult(await reconcileExpired(), true);
      if (!started.ok) throw new Error(`Google Drive upload initialization failed (${started.status}).`);
      const location = started.headers.get('location');
      if (!location) throw new Error('Google Drive did not return an upload session.');
      session = validateUploadSession(location);
      await onSession?.({ session, size, mtimeMs: initial.mtimeMs, md5 });
    }

    let committed = 0;
    let retries = 0;
    let probing = Boolean(resume?.session);
    onProgress?.(0, size);

    while (committed < size || probing) {
      signal.throwIfAborted();
      const current = await file.stat();
      if (current.size !== size || current.mtimeMs !== initial.mtimeMs) throw new Error('The local upload file changed.');
      let response: Response;
      let sentUntil = committed;

      try {
        if (probing) {
          response = await send(session, { method: 'PUT', headers: { 'Content-Length': '0', 'Content-Range': `bytes */${size}` } });
        } else {
          const length = Math.min(UPLOAD_CHUNK_BYTES, size - committed);
          const chunk = new Uint8Array(length);
          const { bytesRead } = await file.read(chunk, 0, length, committed);
          if (bytesRead !== length) throw new Error('Could not read complete upload chunk.');
          sentUntil = committed + length;
          response = await send(session, {
            method: 'PUT',
            headers: { 'Content-Type': mimeType, 'Content-Length': String(length), 'Content-Range': `bytes ${committed}-${sentUntil - 1}/${size}` },
            body: chunk,
          });
        }
      } catch {
        signal.throwIfAborted();
        retries += 1;
        if (retries > 3) throw new Error('Upload interrupted; retry limit reached.');
        await delay(250 * 2 ** (retries - 1), undefined, { signal });
        probing = true;
        continue;
      }

      if (response.status === 200 || response.status === 201) {
        return validateResult(await response.json());
      }
      await response.body?.cancel();
      if (response.status === 404 && resume && reconcileExpired) return validateResult(await reconcileExpired(), true);
      if (response.status === 308) {
        if (response.headers.has('location')) throw new Error('Unexpected upload redirect.');
        const next = getCommittedBytes(response.headers.get('range'), size);
        if (next < committed || (!probing && next > sentUntil) || next >= size) throw new Error('Unexpected upload acknowledgment.');
        if (next === committed) {
          retries += 1;
          if (retries > 3) throw new Error('Upload stopped making progress.');
        } else {
          retries = 0;
        }
        committed = next;
        probing = false;
        onProgress?.(committed, size);
        continue;
      }
      if (isRetryable(response.status)) {
        retries += 1;
        if (retries > 3) throw new Error('Upload interrupted; retry limit reached.');
        await delay(250 * 2 ** (retries - 1), undefined, { signal });
        probing = true;
        continue;
      }
      throw new Error(`Google Drive upload failed (${response.status}).`);
    }
    throw new Error('Google Drive upload ended without confirmation.');
  } finally {
    await file.close();
  }
}
