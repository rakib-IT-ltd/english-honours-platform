const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const SIDE = 400;
const MAX_BYTES = 350_000;

export const PHOTO_ACCEPT = ACCEPTED.join(',');

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Crops a picture to a centred square, shrinks it to 400 px and re-encodes it small (WebP or JPEG). */
export async function preparePhoto(file: File): Promise<Blob> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP picture.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This file could not be read as a picture.');
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot prepare pictures.');
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    SIDE,
    SIDE,
  );
  bitmap.close();
  for (const quality of [0.86, 0.7, 0.55, 0.4]) {
    const webp = await toBlob(canvas, 'image/webp', quality);
    const blob =
      webp && webp.type === 'image/webp' ? webp : await toBlob(canvas, 'image/jpeg', quality);
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('This picture is too large even after shrinking. Try another one.');
}
