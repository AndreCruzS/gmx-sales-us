// Display Walls — the two copies of a picture, made in the browser.
//
// A rendering is 9 MB on average and reaches 30; a phone photo is 3 to 5. No
// screen should pull that to show a square in a grid. So before a picture goes
// to the bucket the browser makes two JPEGs of it:
//
//   the LIGHT COPY  longest side 1600 px  what opening a document shows
//   the THUMBNAIL   longest side  480 px  what a grid shows
//
// The original is uploaded untouched beside them. Nothing here calls
// Supabase's image transformation, so its limits on size and format never
// apply. When the browser cannot decode the file (a HEIC outside Safari, a
// damaged file) there are no copies: the document is stored all the same and
// shown as a named tile.

export const VIEW_MAX = 1600;
export const THUMB_MAX = 480;

/** The size of a copy: the longest side brought down to `max`, never enlarged, whole pixels. */
export function viewSize(width: number, height: number, max = VIEW_MAX): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= max) return { width, height };
  const k = max / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

export interface ImageCopies {
  view: Blob;
  thumb: Blob;
  /** The ORIGINAL's size in pixels. */
  pixelWidth: number;
  pixelHeight: number;
}

type Drawable = ImageBitmap | HTMLImageElement;

async function decode(file: Blob): Promise<{ source: Drawable; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      // The photo is turned the way the phone held it (EXIF), as an <img> shows it.
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
    } catch {
      // Some browsers show in an <img> what createImageBitmap refuses.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function jpeg(source: CanvasImageSource, width: number, height: number, quality: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  // A JPEG has no transparency: what was see-through in a PNG becomes paper, not black.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return {
    canvas,
    blob: new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", quality),
    ),
  };
}

/** The two JPEGs of something already drawable: a decoded picture, or a PDF's first page on a canvas. */
export async function copiesFrom(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<Pick<ImageCopies, "view" | "thumb">> {
  const v = viewSize(width, height, VIEW_MAX);
  const view = jpeg(source, v.width, v.height, 0.82);
  // The thumbnail is drawn from the light copy: a second, gentler step down.
  const t = viewSize(v.width, v.height, THUMB_MAX);
  const thumb = jpeg(view.canvas, t.width, t.height, 0.8);
  return { view: await view.blob, thumb: await thumb.blob };
}

/** The light copy and the thumbnail of a picture; null when this browser cannot read it. Never throws. */
export async function makeCopies(file: Blob): Promise<ImageCopies | null> {
  try {
    const { source, width, height, done } = await decode(file);
    try {
      if (!width || !height) return null;
      return { ...(await copiesFrom(source, width, height)), pixelWidth: width, pixelHeight: height };
    } finally {
      done();
    }
  } catch {
    return null;
  }
}
