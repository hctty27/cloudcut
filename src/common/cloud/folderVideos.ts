import { isDriveRegularFile } from './googleDrive.js';
import type { GoogleDriveFile, GoogleDriveFilePage, GoogleDriveListFilesInput } from './googleDrive.js';

// Bound a single interactive traversal; refuse incomplete results instead of silently truncating.
const maxPages = 10000;
const maxFiles = 100000;
const folderMimeType = 'application/vnd.google-apps.folder';

export async function collectCloudFolderFiles({ parentId, driveId, recursive, listFiles }: {
  parentId: string;
  driveId?: string | undefined;
  recursive: boolean;
  listFiles: (input: GoogleDriveListFilesInput) => Promise<GoogleDriveFilePage>;
}) {
  const folders = [parentId];
  const seenFolders = new Set(folders);
  const files = new Map<string, GoogleDriveFile>();
  let pages = 0;
  let nextFolder = 0;
  while (nextFolder < folders.length) {
    const folder = folders[nextFolder]!;
    nextFolder += 1;
    const seenTokens = new Set<string>();
    let pageToken: string | undefined;
    do {
      pages += 1;
      if (pages > maxPages) throw new Error('Cloud folder listing incomplete');
      const page = await listFiles({ parentId: folder, ...(driveId && { driveId }), ...(pageToken && { pageToken }) });
      if (page.incompleteSearch) throw new Error('Cloud folder listing incomplete');
      for (const file of page.files) {
        if (isDriveRegularFile(file)) files.set(file.id, file);
        if (!recursive || file.mimeType !== folderMimeType || seenFolders.has(file.id)) continue;
        seenFolders.add(file.id);
        folders.push(file.id);
      }
      if (files.size > maxFiles || folders.length > maxPages) throw new Error('Cloud folder listing incomplete');
      pageToken = page.nextPageToken;
      if (pageToken && seenTokens.has(pageToken)) throw new Error('Cloud folder listing incomplete');
      if (pageToken) seenTokens.add(pageToken);
    } while (pageToken);
  }
  return files.values().toArray();
}
