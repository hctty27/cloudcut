import type { GoogleDriveFile } from './googleDrive.js';

export function formatCloudSize(value: string | undefined) {
  if (value == null) return undefined;
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return undefined;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function formatCloudDuration(value: string | undefined) {
  if (value == null) return undefined;
  const milliseconds = Number(value);
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return undefined;
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export function filterCloudVideos(files: GoogleDriveFile[], query: string, sort: 'name' | 'size' | 'duration') {
  const search = query.trim().toLowerCase();
  const filtered = files.filter((file) => file.name.toLowerCase().includes(search));
  return filtered.toSorted((a, b) => {
    let order = 0;
    if (sort === 'size') order = (Number(b.size) || 0) - (Number(a.size) || 0);
    else if (sort === 'duration') order = (Number(b.videoMediaMetadata?.durationMillis) || 0) - (Number(a.videoMediaMetadata?.durationMillis) || 0);
    return order || a.name.localeCompare(b.name, undefined, { numeric: true });
  });
}
