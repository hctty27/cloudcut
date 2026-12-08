// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { collectCloudFolderVideos } from './folderVideos.js';
import type { GoogleDriveFile, GoogleDriveListFilesInput } from './googleDrive.js';

const video = (id: string): GoogleDriveFile => ({ id, name: id, mimeType: 'video/mp4' });
const folder = (id: string): GoogleDriveFile => ({ id, name: id, mimeType: 'application/vnd.google-apps.folder' });

describe('cloud folder traversal', () => {
  it('follows pagination and does not recurse by default', async () => {
    const listFiles = async ({ parentId, pageToken }: GoogleDriveListFilesInput) => {
      expect(parentId).toBe('root');
      return pageToken ? { files: [video('b')], incompleteSearch: false } : { files: [video('a'), folder('child')], nextPageToken: 'next', incompleteSearch: false };
    };
    const result = await collectCloudFolderVideos({ parentId: 'root', recursive: false, listFiles });
    expect(result.map((file) => file.id)).toStrictEqual(['a', 'b']);
  });

  it('recurses with the shared drive ID and deduplicates videos and folders', async () => {
    const listFiles = async ({ parentId, driveId }: GoogleDriveListFilesInput) => {
      expect(driveId).toBe('drive');
      return { files: parentId === 'root' ? [video('a'), folder('child')] : [video('a'), video('b'), folder('root')], incompleteSearch: false };
    };
    const result = await collectCloudFolderVideos({ parentId: 'root', driveId: 'drive', recursive: true, listFiles });
    expect(result.map((file) => file.id)).toStrictEqual(['a', 'b']);
  });

  it('rejects incomplete results and repeated page tokens', async () => {
    await expect(collectCloudFolderVideos({ parentId: 'root', recursive: false, listFiles: async () => ({ files: [], incompleteSearch: true }) })).rejects.toThrow('Cloud folder listing incomplete');
    await expect(collectCloudFolderVideos({ parentId: 'root', recursive: false, listFiles: async () => ({ files: [], nextPageToken: 'repeat', incompleteSearch: false }) })).rejects.toThrow('Cloud folder listing incomplete');
  });
});
