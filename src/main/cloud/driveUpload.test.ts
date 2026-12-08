// eslint-disable-next-line import-js/no-extraneous-dependencies
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { join } from 'node:path';

import uploadDriveFile from './driveUpload.js';
import { DRIVE_UPLOAD_ENDPOINT, getCommittedBytes, validateUploadSession } from './driveUploadProtocol.js';

const roots: string[] = [];
const session = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test';
const result = { id: 'new-id', name: 'clip.mp4', size: '6' };

async function input() {
  const root = await mkdtemp(join(tmpdir(), 'cloudcut-upload-test-'));
  roots.push(root);
  const path = join(root, 'clip.mp4');
  await writeFile(path, 'abcdef');
  return { path, name: 'clip.mp4', mimeType: 'video/mp4', fileId: 'new-id', signal: new AbortController().signal };
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('resumable Drive upload', () => {
  it('rejects external session URLs and invalid acknowledgments', () => {
    expect(validateUploadSession(session)).toBe(session);
    expect(() => validateUploadSession('https://example.com/upload/drive/v3/files?upload_id=test')).toThrow(/Invalid/);
    expect(getCommittedBytes('bytes=0-2', 6)).toBe(3);
    expect(getCommittedBytes(null, 6)).toBe(0);
    expect(() => getCommittedBytes('bytes=0-8', 6)).toThrow(/Invalid/);
  });

  it('creates a new file and resumes using acknowledged bytes', async () => {
    const source = await input();
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockResolvedValueOnce(new Response(null, { status: 308, headers: { Range: 'bytes=0-2' } }))
      .mockResolvedValueOnce(Response.json(result));
    const progress: number[] = [];
    await expect(uploadDriveFile({ ...source, request, onProgress: (bytes) => { progress.push(bytes); } })).resolves.toStrictEqual(result);
    expect(request.mock.calls[0]?.[0]).toBe(DRIVE_UPLOAD_ENDPOINT);
    expect(request.mock.calls[0]?.[1].body).toBe(JSON.stringify({ id: 'new-id', name: 'clip.mp4', mimeType: 'video/mp4' }));
    expect(new Headers(request.mock.calls[2]?.[1].headers).get('Content-Range')).toBe('bytes 3-5/6');
    expect(request.mock.calls[2]?.[1].body).toStrictEqual(new TextEncoder().encode('def'));
    expect(progress).toStrictEqual([0, 3, 6]);
  });

  it('includes only the explicitly selected parent when creating a new file', async () => {
    const source = await input();
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockResolvedValueOnce(Response.json(result));
    await expect(uploadDriveFile({ ...source, request, parentId: 'folder-id' })).resolves.toStrictEqual(result);
    expect(request.mock.calls[0]?.[1].body).toBe(JSON.stringify({ id: 'new-id', name: 'clip.mp4', mimeType: 'video/mp4', parents: ['folder-id'] }));
  });

  it('probes the same session after an interrupted response', async () => {
    const source = await input();
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce(Response.json(result));
    await expect(uploadDriveFile({ ...source, request })).resolves.toStrictEqual(result);
    expect(request).toHaveBeenCalledTimes(3);
    expect(new Headers(request.mock.calls[2]?.[1].headers).get('Content-Range')).toBe('bytes */6');
  });

  it('saves the session before sending file bytes', async () => {
    const source = await input();
    const info = await stat(source.path);
    const checkpoint = vi.fn<(value: { session: string, size: number, mtimeMs: number, md5: string }) => Promise<void>>().mockResolvedValue(undefined);
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockImplementationOnce(async () => {
        expect(checkpoint).toHaveBeenCalledWith({ session, size: 6, mtimeMs: info.mtimeMs, md5: 'e80b5017098950fc58aad83c8c14978e' });
        return Response.json(result);
      });
    await expect(uploadDriveFile({ ...source, request, onSession: checkpoint })).resolves.toStrictEqual(result);
  });

  it('resumes a saved session by probing before sending any bytes', async () => {
    const source = await input();
    const info = await stat(source.path);
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { status: 308, headers: { Range: 'bytes=0-2' } }))
      .mockResolvedValueOnce(Response.json(result));
    await expect(uploadDriveFile({ ...source, request, resume: { session, size: 6, mtimeMs: info.mtimeMs } })).resolves.toStrictEqual(result);
    expect(request.mock.calls[0]?.[0]).toBe(session);
    expect(new Headers(request.mock.calls[0]?.[1].headers).get('Content-Range')).toBe('bytes */6');
    expect(new Headers(request.mock.calls[1]?.[1].headers).get('Content-Range')).toBe('bytes 3-5/6');
  });

  it('rejects changed local files before sending a resume request', async () => {
    const source = await input();
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
    await expect(uploadDriveFile({ ...source, request, resume: { session, size: 5, mtimeMs: 0 } })).rejects.toThrow(/changed/);
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects a changed content hash before any request', async () => {
    const source = await input();
    const info = await stat(source.path);
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
    await expect(uploadDriveFile({ ...source, request, resume: { session, size: 6, mtimeMs: info.mtimeMs, md5: '0'.repeat(32) } })).rejects.toThrow(/changed/);
    expect(request).not.toHaveBeenCalled();
  });

  it('reconciles an expired session only when the existing file matches the checksum', async () => {
    const source = await input();
    const info = await stat(source.path);
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockResolvedValue(new Response(null, { status: 404 }));
    const existing = { ...result, md5Checksum: 'e80b5017098950fc58aad83c8c14978e' };
    const resume = { session, size: 6, mtimeMs: info.mtimeMs };
    await expect(uploadDriveFile({ ...source, request, resume, reconcileExpired: async () => existing })).resolves.toStrictEqual(existing);
    await expect(uploadDriveFile({ ...source, request, resume, reconcileExpired: async () => ({ ...existing, md5Checksum: '0'.repeat(32) }) })).rejects.toThrow(/did not match/);
    expect(request.mock.calls.every(([url]) => url === session)).toBe(true);
  });

  it('reuses an allocated ID and reconciles a conflicting create before sending bytes', async () => {
    const source = await input();
    const info = await stat(source.path);
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockResolvedValue(new Response(null, { status: 409 }));
    const existing = { ...result, md5Checksum: 'e80b5017098950fc58aad83c8c14978e' };
    const onPrepared = vi.fn<(value: { size: number, mtimeMs: number, md5: string }) => Promise<void>>().mockResolvedValue(undefined);
    await expect(uploadDriveFile({ ...source, request, onPrepared, resume: { size: 6, mtimeMs: info.mtimeMs }, reconcileExpired: async () => existing })).resolves.toStrictEqual(existing);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toBe(DRIVE_UPLOAD_ENDPOINT);
    expect(onPrepared).toHaveBeenCalledWith({ size: 6, mtimeMs: info.mtimeMs, md5: existing.md5Checksum });
  });

  it('accepts a real HTTP 308 acknowledgment without following redirects', async () => {
    const source = await input();
    let calls = 0;
    const server = createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        calls += 1;
        if (calls === 1) res.writeHead(200, { Location: session }).end();
        else if (calls === 2) res.writeHead(308, { Range: 'bytes=0-2' }).end();
        else res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
      });
    });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No test server address.');
      const request = async (_url: string, init: RequestInit) => fetch(`http://127.0.0.1:${address.port}`, init);
      await expect(uploadDriveFile({ ...source, request })).resolves.toStrictEqual(result);
      expect(calls).toBe(3);
    } finally {
      await new Promise<void>((resolve) => { server.close(() => resolve()); });
    }
  });

  it('rejects a 308 containing an external redirect location', async () => {
    const source = await input();
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockResolvedValueOnce(new Response(null, { status: 308, headers: { Location: 'https://example.com/', Range: 'bytes=0-2' } }));
    await expect(uploadDriveFile({ ...source, request })).rejects.toThrow(/Unexpected upload redirect/);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('stops when a session expires instead of creating a duplicate', async () => {
    const source = await input();
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { headers: { Location: session } }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(uploadDriveFile({ ...source, request })).rejects.toThrow(/404/);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
