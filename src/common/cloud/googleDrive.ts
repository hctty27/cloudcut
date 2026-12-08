import { z } from 'zod';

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
