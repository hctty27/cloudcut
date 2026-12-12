// Match local folder enumeration: ignore Finder metadata, not file extensions.
export function isSelectableFileName(name: string) {
  return name !== '.DS_Store';
}
