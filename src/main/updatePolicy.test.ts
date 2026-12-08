// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { isMatchingSigner, newerCloudCutReleaseVersion, newerStableVersion } from './updatePolicy.js';
import { getReleaseTag, getReleaseUrl, compareReleasesUrl } from '../common/constants.js';

describe('CloudCut update policy', () => {
  it('accepts only a strictly newer stable version', () => {
    expect(newerStableVersion('1.0.0', 'v1.0.1')).toBe('1.0.1');
    for (const version of ['1.0.0', '0.9.9', '2.0.0-beta.1', 'garbage', null, 123]) {
      expect(newerStableVersion('1.0.0', version)).toBeUndefined();
    }
    expect(newerStableVersion('unknown', '1.0.1')).toBeUndefined();
  });

  it('only accepts newer stable CloudCut release tags', () => {
    expect(newerCloudCutReleaseVersion('1.0.0', 'cloudcut-v1.0.1')).toBe('1.0.1');
    for (const tag of ['v2.0.0', '2.0.0', 'cloudcut-v1.0.0', 'cloudcut-v0.9.0', 'cloudcut-v2.0.0-beta.1', 'cloudcut-v2.0.0+build', 'cloudcut-v02.0.0', null, 123]) {
      expect(newerCloudCutReleaseVersion('1.0.0', tag)).toBeUndefined();
    }
  });

  it('uses namespaced release and comparison links', () => {
    expect(getReleaseTag('1.0.0')).toBe('cloudcut-v1.0.0');
    expect(getReleaseUrl('1.0.0')).toBe('https://github.com/hctty27/cloudcut/releases/tag/cloudcut-v1.0.0');
    expect(compareReleasesUrl('1.0.0', '1.0.1')).toBe('https://github.com/hctty27/cloudcut/compare/cloudcut-v1.0.0...cloudcut-v1.0.1');
  });

  it('rejects unsigned or mismatched installers', () => {
    const signer = 'A'.repeat(40);
    expect(isMatchingSigner(signer, signer)).toBe(true);
    expect(isMatchingSigner(signer, 'B'.repeat(40))).toBe(false);
    expect(isMatchingSigner(signer, undefined)).toBe(false);
    expect(isMatchingSigner(undefined, undefined)).toBe(false);
    expect(isMatchingSigner('invalid', 'invalid')).toBe(false);
  });
});
