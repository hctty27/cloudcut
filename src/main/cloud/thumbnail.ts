const maxThumbnailBytes = 512 * 1024;

export async function resolveDriveThumbnail(hint: string | undefined, fetchImage: (link: string) => Promise<string | undefined>, refresh: () => Promise<string | undefined>) {
  if (hint) {
    const data = await fetchImage(hint).catch(() => undefined);
    if (data) return data;
  }
  const link = await refresh();
  if (!link) return undefined;
  return fetchImage(link).catch(() => undefined);
}

export function isAllowedThumbnailUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && (['googleusercontent.com', 'googleapis.com'].some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)));
  } catch {
    return false;
  }
}

export async function fetchDriveThumbnail(link: string, accessToken: string, request = fetch) {
  if (!isAllowedThumbnailUrl(link)) return undefined;
  const response = await request(link, {
    headers: { Authorization: `Bearer ${accessToken}` },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  const type = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (!response.ok || !response.body || !type || !['image/jpeg', 'image/png', 'image/webp'].includes(type) || Number(response.headers.get('content-length')) > maxThumbnailBytes) {
    await response.body?.cancel();
    return undefined;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxThumbnailBytes) {
        await reader.cancel();
        return undefined;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (length === 0) return undefined;
  return `data:${type};base64,${Buffer.concat(chunks).toString('base64')}`;
}
