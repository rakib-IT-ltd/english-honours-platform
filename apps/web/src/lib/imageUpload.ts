import { uploadImage } from './adminApi';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIDE = 1600;
const MAX_BYTES = 1_400_000;

export const IMAGE_ACCEPT = ACCEPTED.join(',');

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Shrinks a picture before it is sent: longest side at most 1600 px, re-encoded (WebP, or JPEG where
 * the browser cannot write WebP) until it fits the server's limit. Throws a readable message.
 */
export async function preparePicture(file: File): Promise<Blob> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP picture.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This file could not be read as a picture.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot prepare pictures.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.86, 0.72, 0.58, 0.44]) {
    const webp = await toBlob(canvas, 'image/webp', quality);
    const blob =
      webp && webp.type === 'image/webp' ? webp : await toBlob(canvas, 'image/jpeg', quality);
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('This picture is too large even after shrinking. Try a smaller one.');
}

/** Prepares and uploads a picture; returns the path to put in the text (`/study-images/<id>`). */
export async function uploadPicture(file: File): Promise<string> {
  const blob = await preparePicture(file);
  return (await uploadImage(blob)).path;
}
