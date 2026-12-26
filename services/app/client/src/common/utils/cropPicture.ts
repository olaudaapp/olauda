import {
  CROP_OUTPUT_SIZE,
  type CropFrame,
  type CropView,
} from '@/common/utils/cropView';

const OUTPUT_TYPE = 'image/jpeg';
const OUTPUT_QUALITY = 0.92;

/** A chosen file, ready to be drawn. Its `url` is the caller's to revoke. */
export interface LoadedPicture {
  image: HTMLImageElement;
  url: string;
}

/** Rejects for a file the browser cannot show, such as HEIC outside Safari. */
export async function loadPicture(file: Blob): Promise<LoadedPicture> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    // An SVG without a size of its own has none to crop by.
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('The picture has no size.');
    }
    // Decoded ahead, or the first frame of the dialog would wait for it. A
    // refusal only means that it is decoded later.
    await image.decode().catch(() => undefined);
    return { image, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/** Cuts out the square around the circle. */
export async function cropPicture(
  image: HTMLImageElement,
  frame: CropFrame,
  view: CropView,
  quarterTurns: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CROP_OUTPUT_SIZE;
  canvas.height = CROP_OUTPUT_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The browser has no canvas to crop with.');

  // JPEG has no transparency and would turn it black.
  context.fillStyle = 'white';
  context.fillRect(0, 0, CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);

  // One unit is the circle's diameter from here on, as in the view.
  context.translate(CROP_OUTPUT_SIZE / 2, CROP_OUTPUT_SIZE / 2);
  context.scale(CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);
  context.rotate((quarterTurns * Math.PI) / 2);
  context.imageSmoothingQuality = 'high';
  const width = frame.width * view.zoom;
  const height = frame.height * view.zoom;
  context.drawImage(
    image,
    view.x - width / 2,
    view.y - height / 2,
    width,
    height,
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('The crop came out empty.')),
      OUTPUT_TYPE,
      OUTPUT_QUALITY,
    );
  });
}
