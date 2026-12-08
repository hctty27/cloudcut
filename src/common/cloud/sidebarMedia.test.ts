// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { filterCloudVideos, formatCloudDuration, formatCloudSize } from './sidebarMedia.js';

describe('cloud sidebar media', () => {
  it('formats metadata without downloading content', () => {
    expect(formatCloudSize('1048576')).toBe('1.0 MB');
    expect(formatCloudDuration('65000')).toBe('1:05');
    expect(formatCloudSize(undefined)).toBeUndefined();
  });
  it('filters and sorts without mutating the source list', () => {
    const files = [{ id: 'a', name: 'clip10', mimeType: 'video/mp4', size: '50' }, { id: 'b', name: 'clip2', mimeType: 'video/mp4', size: '100' }, { id: 'c', name: 'other', mimeType: 'video/mp4' }];
    expect(filterCloudVideos(files, 'CLIP', 'name').map((file) => file.id)).toStrictEqual(['b', 'a']);
    expect(filterCloudVideos(files, '', 'size').map((file) => file.id)).toStrictEqual(['b', 'a', 'c']);
    expect(files.map((file) => file.id)).toStrictEqual(['a', 'b', 'c']);
  });
});
