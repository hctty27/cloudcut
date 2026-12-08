import { randomBytes } from 'node:crypto';

export default class MediaPreview {
  private active: { key: string, id: string, mimeType: string, controller: AbortController } | undefined;

  open(id: string, mimeType: string) {
    this.close();
    const key = randomBytes(32).toString('hex');
    this.active = { key, id, mimeType, controller: new AbortController() };
    return `cloudcut-media://preview/${key}`;
  }

  close() {
    this.active?.controller.abort();
    this.active = undefined;
  }

  async handle(request: Request, fetchMedia: (id: string, range: string, signal: AbortSignal) => Promise<Response>): Promise<Response> {
    const { active } = this;
    if (!active || request.url !== `cloudcut-media://preview/${active.key}`) return new Response(null, { status: 404 });
    if (request.method !== 'GET') return new Response(null, { status: 405 });
    const range = request.headers.get('range') ?? 'bytes=0-';
    if (!/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return new Response(null, { status: 416 });
    try {
      const signal = AbortSignal.any([request.signal, active.controller.signal]);
      const upstream = await fetchMedia(active.id, range, signal);
      if (signal.aborted || this.active !== active) {
        await upstream.body?.cancel();
        return new Response(null, { status: 404 });
      }
      if (upstream.status !== 206 && upstream.status !== 416) {
        await upstream.body?.cancel();
        return new Response(null, { status: 502 });
      }
      const headers = new Headers({ 'Content-Type': active.mimeType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' });
      for (const key of ['content-range', 'content-length']) {
        const value = upstream.headers.get(key);
        if (value) headers.set(key, value);
      }
      return new Response(upstream.body, { status: upstream.status, headers });
    } catch {
      return new Response(null, { status: 502 });
    }
  }
}
