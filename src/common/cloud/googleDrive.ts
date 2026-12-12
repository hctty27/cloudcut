import { z } from 'zod';

import { isSelectableFileName } from '../fileSelection.js';

export const GOOGLE_DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const GOOGLE_DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export function hasGoogleDriveWriteScope(scope: string) {
  return scope.split(/\s+/).includes(GOOGLE_DRIVE_FILE_SCOPE);
}

export const googleDriveClientIdSchema = z.string()
  .trim()
  .min(1)
  .max(512)
  .regex(/\.apps\.googleusercontent\.com$/i, 'Enter a Google OAuth Desktop client ID');

export const googleDriveClientSecretSchema = z.string().trim().min(1).max(512);

export const googleDriveListFilesInputSchema = z.object({
  parentId: z.string().trim().min(1).max(1024).default('root'),
  driveId: z.string().trim().min(1).max(1024).optional(),
  query: z.string().trim().max(200).optional(),
  pageToken: z.string().max(4096).optional(),
}).strict();

export type GoogleDriveListFilesInput = z.input<typeof googleDriveListFilesInputSchema>;

export interface GoogleDriveUser {
  displayName?: string;
  emailAddress?: string;
  permissionId?: string;
  photoLink?: string;
}

export interface GoogleDriveStatus {
  configured: boolean;
  clientId?: string;
  connected: boolean;
  canUpload?: boolean;
  user?: GoogleDriveUser;
}

export interface GoogleSharedDrive {
  id: string;
  name: string;
}

export interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  cacheCandidate?: boolean;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  thumbnailLink?: string;
  parents?: string[];
  driveId?: string;
  videoMediaMetadata?: {
    durationMillis?: string;
    width?: number;
    height?: number;
  };
}

export interface GoogleDriveFilePage {
  files: GoogleDriveFile[];
  nextPageToken?: string;
  incompleteSearch: boolean;
}

const backslash = String.fromCodePoint(92);
const singleQuote = String.fromCodePoint(39);

export function escapeGoogleDriveQueryValue(value: string) {
  return value.split(backslash).join(backslash.repeat(2)).split(singleQuote).join(backslash + singleQuote);
}

export function buildGoogleDriveFilesQuery(parentId: string, searchQuery?: string) {
  const quote = singleQuote;
  const parts = ['trashed = false', `${quote}${escapeGoogleDriveQueryValue(parentId)}${quote} in parents`];
  if (searchQuery) parts.push(`name contains ${quote}${escapeGoogleDriveQueryValue(searchQuery)}${quote}`);
  return parts.join(' and ');
}

// Workspace documents, folders and shortcuts are not ordinary downloadable files.
export function isDriveRegularFile(file: Pick<GoogleDriveFile, 'name' | 'mimeType'>) {
  return !file.mimeType.startsWith('application/vnd.google-apps.') && isSelectableFileName(file.name);
}

// Stream passive media only, not active formats such as SVG or HTML.
export function getCloudPreviewKind(mimeType: string): 'video' | 'audio' | 'image' | undefined {
  if (/^video\/[a-z0-9.+-]+$/i.test(mimeType)) return 'video';
  if (/^audio\/[a-z0-9.+-]+$/i.test(mimeType)) return 'audio';
  if (/^image\/(?:jpeg|png|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)$/i.test(mimeType)) return 'image';
  return undefined;
}
