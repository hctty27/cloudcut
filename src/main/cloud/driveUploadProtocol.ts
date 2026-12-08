export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;
export const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,md5Checksum';

export function validateUploadSession(value: string) {
  const url = new URL(value);
  if (url.origin !== 'https://www.googleapis.com' || url.pathname !== '/upload/drive/v3/files' || url.username || url.password || url.hash || !url.searchParams.get('upload_id')) {
    throw new Error('Invalid Google Drive upload session.');
  }
  return url.href;
}

export function getCommittedBytes(range: string | null, size: number) {
  if (range == null) return 0;
  const match = /^bytes=0-(\d+)$/.exec(range);
  if (!match) throw new Error('Invalid upload acknowledgment.');
  const bytes = Number(match[1]) + 1;
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > size) throw new Error('Invalid upload acknowledgment.');
  return bytes;
}
