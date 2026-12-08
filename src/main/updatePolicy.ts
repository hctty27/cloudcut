import semver from 'semver';

export function newerStableVersion(current: string, candidate: unknown): string | undefined {
  if (typeof candidate !== 'string' || !semver.valid(current)) return undefined;
  const version = semver.valid(candidate);
  if (!version || semver.prerelease(version) || !semver.gt(version, current)) return undefined;
  return version;
}

export function isMatchingSigner(installed: string | undefined, downloaded: string | undefined) {
  return installed != null && downloaded != null && /^[A-F0-9]{40}$/.test(installed) && installed === downloaded;
}
