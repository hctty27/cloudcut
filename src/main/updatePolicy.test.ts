// eslint-disable-next-line import-js/no-extraneous-dependencies
import { describe, expect, it } from 'vitest';

import { isMatchingSigner, newerStableVersion } from './updatePolicy.js';

describe('CloudCut update policy', () => {
  it('accepts only a strictly newer stable version', () => {
    expect(newerStableVersion('1.0.0', 'v1.0.1')).toBe('1.0.1');
    for (const version of ['1.0.0', '0.9.9', '2.0.0-beta.1', 'garbage', null, 123]) {
      expect(newerStableVersion('1.0.0', version)).toBeUndefined();
    }
    expect(newerStableVersion('unknown', '1.0.1')).toBeUndefined();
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
