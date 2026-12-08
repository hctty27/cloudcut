// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import {
  buildGoogleDriveFilesQuery,
  GOOGLE_DRIVE_FILE_SCOPE,
  GOOGLE_DRIVE_READONLY_SCOPE,
  hasGoogleDriveWriteScope,
  escapeGoogleDriveQueryValue,
  googleDriveClientIdSchema,
  googleDriveClientSecretSchema,
  googleDriveListFilesInputSchema,
} from './googleDrive.js';

describe('Google Drive schemas', () => {
  it('requires the exact per-file scope for uploads', () => {
    expect(hasGoogleDriveWriteScope(GOOGLE_DRIVE_READONLY_SCOPE)).toBe(false);
    expect(hasGoogleDriveWriteScope(`${GOOGLE_DRIVE_READONLY_SCOPE} ${GOOGLE_DRIVE_FILE_SCOPE}`)).toBe(true);
    expect(hasGoogleDriveWriteScope(`${GOOGLE_DRIVE_FILE_SCOPE}.invalid`)).toBe(false);
  });
  it('requires a nonempty desktop client secret', () => {
    expect(googleDriveClientSecretSchema.parse(' test-placeholder ')).toBe('test-placeholder');
    expect(() => googleDriveClientSecretSchema.parse(' ')).toThrow(/.+/);
  });

  it('accepts a Google OAuth client ID and rejects unrelated values', () => {
    expect(googleDriveClientIdSchema.parse('123456789-example.apps.googleusercontent.com')).toBe('123456789-example.apps.googleusercontent.com');
    expect(() => googleDriveClientIdSchema.parse('not-a-client-id')).toThrow(/.+/);
  });

  it('defaults the folder to My Drive root and rejects unknown fields', () => {
    expect(googleDriveListFilesInputSchema.parse({})).toStrictEqual({ parentId: 'root' });
    expect(() => googleDriveListFilesInputSchema.parse({ parentId: 'root', token: 'secret' })).toThrow(/.+/);
  });

  it('limits folder IDs and search text before calling the Drive API', () => {
    expect(() => googleDriveListFilesInputSchema.parse({ parentId: '' })).toThrow(/.+/);
    expect(() => googleDriveListFilesInputSchema.parse({ parentId: 'root', query: 'x'.repeat(201) })).toThrow(/.+/);
    expect(googleDriveListFilesInputSchema.parse({ parentId: 'folder-1', query: 'sample' })).toStrictEqual({ parentId: 'folder-1', query: 'sample' });
  });
});

describe('Google Drive query construction', () => {
  it('restricts results to the selected parent and excludes trashed files', () => {
    expect(buildGoogleDriveFilesQuery('folder-1')).toBe("trashed = false and 'folder-1' in parents");
  });

  it('escapes quote and backslash characters in user-controlled values', () => {
    const backslash = String.fromCodePoint(92);
    const folderId = `folder${backslash}'1`;
    const searchQuery = `Bob's ${backslash} clip`;
    expect(escapeGoogleDriveQueryValue(folderId)).toBe(`folder${backslash.repeat(3)}'1`);
    expect(escapeGoogleDriveQueryValue(searchQuery)).toBe(`Bob${backslash}'s ${backslash.repeat(2)} clip`);
    const expected = `trashed = false and '${escapeGoogleDriveQueryValue(folderId)}' in parents and name contains '${escapeGoogleDriveQueryValue(searchQuery)}'`;
    expect(buildGoogleDriveFilesQuery(folderId, searchQuery)).toBe(expected);
  });
});
