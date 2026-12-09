// Display Walls — reading a PDF in the browser.
//
// TWO USES. When a PDF is added, its first page is made into a picture (below).
// When one is OPENED, every page is drawn, one under the other, from the
// stored file itself (components/walls/wall-pdf-pages.tsx); the sizes it draws
// at and "which page is this" are worked out here.
//
// A take-off, a pallet sheet or a marketing one-pager is a PDF, and a grid of
// named tiles says nothing about what each one is. So a PDF goes through the
// same door as a picture (image.ts): before it is uploaded its first page is
// drawn, and the same two JPEGs are made of it — the light copy the document
// shows when opened, the thumbnail the grid shows. The PDF itself is stored
// untouched; "Open the original" is the whole document.
//
// The reader (pdf.js) is heavy, so it is fetched only when somebody actually
// adds a PDF. When it cannot read the file (password, damage) there are no
// copies and the document is a named tile, as before.

import { VIEW_MAX, copiesFrom, type ImageCopies } from "./image";

/** The reader, fetched when it is first needed, with its worker told where it is. */
export async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs;
}

/** The widest a page is drawn, and the most pixels one page may take (a phone's canvas gives up past this). */
export const PAGE_MAX_PX = 2400;
export const PAGE_MAX_AREA = 12_000_000;

/**
 * How much a page is scaled to be READ: as wide as its place on screen, in the
 * screen's own pixels — and never coarser than one and a half to the point, so
 * a pinch still shows letters. A roll of drawing ten times longer than wide is
 * brought down to what a canvas can hold.
 */
export function pdfPageScale(widthPt: number, heightPt: number, cssWidth: number, dpr: number): number {
  if (!(widthPt > 0 && heightPt > 0 && cssWidth > 0) || !Number.isFinite(widthPt + heightPt + cssWidth)) return 0;
  const density = Math.min(3, Math.max(1.5, Number.isFinite(dpr) ? dpr : 1));
  let k = Math.min(PAGE_MAX_PX, cssWidth * density) / widthPt;
  const area = widthPt * k * heightPt * k;
  if (area > PAGE_MAX_AREA) k *= Math.sqrt(PAGE_MAX_AREA / area);
  return k;
}

/**
 * The page being read: the one that holds the middle of what is in view.
 * `tops` is where each page starts, down the column; pages count from 1.
 */
export function pageAt(tops: number[], scrollTop: number, viewHeight: number): number {
  const middle = scrollTop + viewHeight / 2;
  let page = 1;
  for (let i = 0; i < tops.length; i += 1) if (tops[i] <= middle) page = i + 1;
  return page;
}

export function isPdf(mime: string): boolean {
  return mime === "application/pdf";
}

/**
 * How much a page is scaled so its longest side is `max` pixels. A PDF page is
 * measured in points (72 to the inch), so a letter page is ENLARGED about
 * twice — it is drawn from its lines and type, not stretched from pixels.
 */
export function pdfScale(widthPt: number, heightPt: number, max = VIEW_MAX): number {
  if (!(widthPt > 0 && heightPt > 0) || !Number.isFinite(widthPt + heightPt)) return 0;
  return max / Math.max(widthPt, heightPt);
}

/** The light copy and the thumbnail of a PDF's first page; null when it cannot be read. Never throws. */
export async function makePdfCopies(file: Blob): Promise<Pick<ImageCopies, "view" | "thumb"> | null> {
  try {
    const pdfjs = await loadPdfjs();
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const doc = await task.promise;
    try {
      const page = await doc.getPage(1);
      const flat = page.getViewport({ scale: 1 });
      const scale = pdfScale(flat.width, flat.height);
      if (!scale) return null;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      // Paper under the page: a PDF with no background would come out black as a JPEG.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      return await copiesFrom(canvas, canvas.width, canvas.height);
    } finally {
      await task.destroy().catch(() => undefined);
    }
  } catch {
    return null;
  }
}
