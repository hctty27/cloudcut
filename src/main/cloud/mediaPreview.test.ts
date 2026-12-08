// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it, vi } from 'vitest';

import MediaPreview from './mediaPreview.js';

describe('cloud preview', () => {
  it('forwards byte ranges and preserves partial response headers', async () => {
    const preview = new MediaPreview();
    const url = preview.open('file-id', 'video/mp4');
    const fetchMedia = vi.fn<(id: string, range: string, signal: AbortSignal) => Promise<Response>>(async () => new Response('abc', { status: 206, headers: { 'Content-Range': 'bytes 2-4/10', 'Content-Length': '3' } }));
    const response = await preview.handle(new Request(url, { headers: { Range: 'bytes=2-4' } }), fetchMedia);
    expect(fetchMedia).toHaveBeenCalledWith('file-id', 'bytes=2-4', expect.any(AbortSignal));
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 2-4/10');
    await expect(response.text()).resolves.toBe('abc');
  });

  it('rejects revoked URLs and invalid ranges before fetching', async () => {
    const preview = new MediaPreview();
    const url = preview.open('file-id', 'video/mp4');
    const fetchMedia = vi.fn<(id: string, range: string, signal: AbortSignal) => Promise<Response>>(async () => new Response(null));
    const invalid = await preview.handle(new Request(url, { headers: { Range: 'bytes=1-2,4-5' } }), fetchMedia);
    expect(invalid.status).toBe(416);
    preview.close();
    const closed = await preview.handle(new Request(url), fetchMedia);
    expect(closed.status).toBe(404);
    expect(fetchMedia).not.toHaveBeenCalled();
  });

  it('refuses a full response when upstream ignores Range', async () => {
    const preview = new MediaPreview();
    const url = preview.open('file-id', 'video/mp4');
    const response = await preview.handle(new Request(url), async () => new Response('full file'));
    expect(response.status).toBe(502);
  });
});
