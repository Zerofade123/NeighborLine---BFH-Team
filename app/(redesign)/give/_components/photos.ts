/*
  Browser-side photo preparation for Give: decode any image the device gives us,
  shrink it to 1400 px on the long side and re-encode it as JPEG under the server's data URL limit.
*/
import { limits } from "@/lib/client/categories";

export class PhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhotoError";
  }
}

export const NOT_A_PHOTO = "That file isn't a photo";
export const TOO_LARGE = "This photo is too large even after shrinking";

const LONG_SIDE = 1400;
const STEPS: [number, number][] = [
  [LONG_SIDE, 0.85],
  [LONG_SIDE, 0.75],
  [LONG_SIDE, 0.65],
  [1200, 0.6],
  [1000, 0.55],
];

function looksLikeImage(file: File): boolean {
  return file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.name);
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // Fall through to <img>, which some browsers decode more formats with (HEIC on Safari).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoError(NOT_A_PHOTO);
  }
}

/** Turn a picked file into a JPEG data URL the server accepts. Throws PhotoError with a message to show. */
export async function prepareImage(file: File): Promise<string> {
  if (!looksLikeImage(file)) throw new PhotoError(NOT_A_PHOTO);
  const image = await decode(file);
  try {
    if (!image.width || !image.height) throw new PhotoError(NOT_A_PHOTO);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new PhotoError(TOO_LARGE);
    for (const [side, quality] of STEPS) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      // JPEG has no transparency: paint a white ground first so transparent PNGs don't turn black.
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.startsWith("data:image/jpeg;base64,") && url.length <= limits.photoDataUrl) return url;
    }
    throw new PhotoError(TOO_LARGE);
  } finally {
    image.close();
  }
}
