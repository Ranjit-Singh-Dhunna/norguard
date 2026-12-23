/** Resolves public asset paths cleanly under both '/' and subpath hosts like GitHub Pages. */
export function assetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  return `${import.meta.env.BASE_URL}${clean}`;
}
