// Shrinks product photos in the browser before they are uploaded:
// max 1600 px on the longest side, re-encoded as WebP (JPEG if WebP is unavailable).
// A 4 MB phone photo typically becomes 100-300 KB, so the storage bucket lasts much longer.
const MAX_SIDE = 1600;
const WEBP_QUALITY = 0.82;
const JPEG_QUALITY = 0.85;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" } as unknown as ImageBitmapOptions);
  } catch {
    return await createImageBitmap(file);
  }
}

export async function compressImage(file: File): Promise<File> {
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error(`${file.name} : image trop lourde (25 Mo maximum).`);
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(file);
  } catch {
    // Not decodable here: let the normal upload validation report it.
    return file;
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  let blob = await toBlob(canvas, "image/webp", WEBP_QUALITY);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", JPEG_QUALITY);
  if (!blob) return file;
  // Already small and not resized: keep the original.
  if (scale === 1 && blob.size >= file.size) return file;

  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${base}.${ext}`, { type: blob.type });
}