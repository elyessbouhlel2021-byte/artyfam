// Product images can live in Supabase Storage (path like products/<id>/<file>.webp)
// or in Google Drive (path stored as "gdrive:<fileId>": no upload, no storage used).
export const GDRIVE_PREFIX = "gdrive:";

export function isGdrive(path: string): boolean {
  return path.startsWith(GDRIVE_PREFIX);
}

/** Extracts a Drive file id from a share link, or accepts a bare id. Folder links return null. */
export function parseGdriveId(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{20,}$/.test(s)) return s;
  const m = s.match(/\/d\/([A-Za-z0-9_-]{20,})/) ?? s.match(/[?&]id=([A-Za-z0-9_-]{20,})/);
  return m?.[1] ?? null;
}

export function gdriveUrl(id: string, width = 1200): string {
  return `https://lh3.googleusercontent.com/d/${id}=w${width}`;
}

/** Public URL of a stored image path, whatever its source. */
export function resolveImageUrl(path: string, storageUrl: (p: string) => string): string {
  return isGdrive(path) ? gdriveUrl(path.slice(GDRIVE_PREFIX.length)) : storageUrl(path);
}