import semver from 'semver';
import { releaseTagPrefix } from '../common/constants.js';

export function newerStableVersion(current: string, candidate: unknown): string | undefined {
  if (typeof candidate !== 'string' || !semver.valid(current)) return undefined;
  const version = semver.valid(candidate);
  if (!version || semver.prerelease(version) || !semver.gt(version, current)) return undefined;
  return version;
}

export function newerCloudCutReleaseVersion(current: string, tag: unknown): string | undefined {
  if (typeof tag !== 'string' || !tag.startsWith(releaseTagPrefix)) return undefined;
  const version = tag.slice(releaseTagPrefix.length);
  if (!/^\d+\.\d+\.\d+$/.test(version)) return undefined;
  return newerStableVersion(current, version);
}

export function isMatchingSigner(installed: string | undefined, downloaded: string | undefined) {
  return installed != null && downloaded != null && /^[A-F0-9]{40}$/.test(installed) && installed === downloaded;
}
