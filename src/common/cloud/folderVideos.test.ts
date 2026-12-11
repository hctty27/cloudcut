// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { collectCloudFolderFiles } from './folderVideos.js';
import { getCloudPreviewKind } from './googleDrive.js';
import type { GoogleDriveFile, GoogleDriveListFilesInput } from './googleDrive.js';

const video = (id: string): GoogleDriveFile => ({ id, name: id, mimeType: 'video/mp4' });
const folder = (id: string): GoogleDriveFile => ({ id, name: id, mimeType: 'application/vnd.google-apps.folder' });

describe('cloud folder traversal', () => {
  it('follows pagination and does not recurse by default', async () => {
    const listFiles = async ({ parentId, pageToken }: GoogleDriveListFilesInput) => {
      expect(parentId).toBe('root');
      return pageToken ? { files: [video('b')], incompleteSearch: false } : { files: [video('a'), folder('child')], nextPageToken: 'next', incompleteSearch: false };
    };
    const result = await collectCloudFolderFiles({ parentId: 'root', recursive: false, listFiles });
    expect(result.map((file) => file.id)).toStrictEqual(['a', 'b']);
  });

  it('recurses with the shared drive ID and deduplicates videos and folders', async () => {
    const listFiles = async ({ parentId, driveId }: GoogleDriveListFilesInput) => {
      expect(driveId).toBe('drive');
      return { files: parentId === 'root' ? [video('a'), folder('child')] : [video('a'), video('b'), folder('root')], incompleteSearch: false };
    };
    const result = await collectCloudFolderFiles({ parentId: 'root', driveId: 'drive', recursive: true, listFiles });
    expect(result.map((file) => file.id)).toStrictEqual(['a', 'b']);
  });

  it('includes photos, audio and ordinary files but excludes Workspace objects and Finder metadata', async () => {
    const file = (name: string, mimeType: string): GoogleDriveFile => ({ id: name, name, mimeType });
    const files = [video('video'), file('photo.jpg', 'image/jpeg'), file('sound.flac', 'audio/flac'), file('unknown.bin', 'application/octet-stream'), file('.DS_Store', 'application/octet-stream'), file('shortcut', 'application/vnd.google-apps.shortcut'), file('doc', 'application/vnd.google-apps.document'), folder('folder')];
    const result = await collectCloudFolderFiles({ parentId: 'root', recursive: false, listFiles: async () => ({ files, incompleteSearch: false }) });
    expect(result.map((item) => item.name)).toStrictEqual(['video', 'photo.jpg', 'sound.flac', 'unknown.bin']);
  });

  it('only allows passive media to be streamed', () => {
    expect(getCloudPreviewKind('image/jpeg')).toBe('image');
    expect(getCloudPreviewKind('audio/mpeg')).toBe('audio');
    expect(getCloudPreviewKind('video/mp4')).toBe('video');
    expect(getCloudPreviewKind('image/svg+xml')).toBeUndefined();
    expect(getCloudPreviewKind('text/html')).toBeUndefined();
  });

  it('rejects incomplete results and repeated page tokens', async () => {
    await expect(collectCloudFolderFiles({ parentId: 'root', recursive: false, listFiles: async () => ({ files: [], incompleteSearch: true }) })).rejects.toThrow('Cloud folder listing incomplete');
    await expect(collectCloudFolderFiles({ parentId: 'root', recursive: false, listFiles: async () => ({ files: [], nextPageToken: 'repeat', incompleteSearch: false }) })).rejects.toThrow('Cloud folder listing incomplete');
  });
});
