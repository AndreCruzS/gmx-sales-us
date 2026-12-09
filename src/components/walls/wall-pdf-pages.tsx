"use client";

// EVERY PAGE OF A PDF, one under the other, in the sheet that opens a document.
//
// The grid and the first moment of the sheet show the picture made of page 1
// when the file was added (lib/walls/pdf.ts). The pages themselves are drawn
// here from the stored file: as wide as the column, so they are read by
// scrolling, like any reader. Only the pages in view and the ones next to them
// are kept drawn — a hundred-page take-off does not hold a hundred canvases.
//
// A file the reader cannot open (a password, a damaged file, a link that ran
// out) keeps its first page and says so; "Open the original" is always there.

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { loadPdfjs, pageAt, pdfPageScale } from "@/lib/walls/pdf";

export interface OpenPdf {
  doc: PDFDocumentProxy | null;
  /** Height over width of page 1: every page takes that shape until it is drawn. */
  ratio: number;
  failed: boolean;
}

/**
 * The file behind one version, opened once. `id` says which version; the first
 * link it was given is the one read from, so a link renewed while somebody is
 * reading does not start the file over.
 */
export function usePdfDocument(id: string, url: string | undefined): OpenPdf {
  const [held, setHeld] = useState<{ id: string; url: string } | null>(null);
  if (url && held?.id !== id) setHeld({ id, url });
  const src = held?.id === id ? held.url : undefined;

  const [open, setOpen] = useState<{ src: string; doc: PDFDocumentProxy; ratio: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!src) return;
    let gone = false;
    let task: { promise: Promise<PDFDocumentProxy>; destroy: () => Promise<void> } | undefined;
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        if (gone) return;
        task = pdfjs.getDocument({ url: src });
        const doc = await task.promise;
        const first = (await doc.getPage(1)).getViewport({ scale: 1 });
        if (!gone) setOpen({ src, doc, ratio: first.width > 0 ? first.height / first.width : 1.294 });
      } catch {
        if (!gone) setFailed(src);
      }
    })();
    return () => {
      gone = true;
      void task?.destroy().catch(() => undefined);
    };
  }, [src]);

  const mine = open && open.src === src ? open : null;
  return { doc: mine?.doc ?? null, ratio: mine?.ratio ?? 1.294, failed: !!src && failed === src };
}

function Page({
  doc,
  n,
  of,
  ratio,
  root,
  under,
}: {
  doc: PDFDocumentProxy;
  n: number;
  of: number;
  ratio: number;
  root: HTMLDivElement;
  /** Shown under the page until it is drawn: page 1 has its picture already. */
  under?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n === 1);
  const [own, setOwn] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // A screen's height above and below what is in view: the next page is
    // there before it is scrolled to.
    const watch = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root,
      rootMargin: "100% 0px",
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [root]);

  useEffect(() => {
    const c = canvas.current;
    const el = box.current;
    if (!near || !c || !el) return;
    let gone = false;
    let task: { promise: Promise<unknown>; cancel: () => void } | undefined;
    (async () => {
      try {
        const page = await doc.getPage(n);
        if (gone) return;
        const flat = page.getViewport({ scale: 1 });
        if (flat.width > 0) setOwn(flat.height / flat.width);
        const k = pdfPageScale(flat.width, flat.height, el.clientWidth, window.devicePixelRatio || 1);
        if (!k) return;
        const viewport = page.getViewport({ scale: k });
        c.width = Math.max(1, Math.round(viewport.width));
        c.height = Math.max(1, Math.round(viewport.height));
        const ctx = c.getContext("2d");
        if (!ctx) return;
        // Paper under the page: one with no background would show the sheet through.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        task = page.render({ canvas: c, canvasContext: ctx, viewport });
        await task.promise;
      } catch {
        // Scrolled past before it was done, or a page the reader cannot draw: left as paper.
      }
    })();
    return () => {
      gone = true;
      task?.cancel();
      // Out of reach: the pixels go back, the place stays.
      c.width = 0;
      c.height = 0;
    };
  }, [near, doc, n]);

  return (
    <div
      ref={box}
      className="dw-pdf-page"
      style={{ aspectRatio: `1 / ${own ?? ratio}`, backgroundImage: under ? `url("${under}")` : undefined }}
    >
      <canvas ref={canvas} role="img" aria-label={`Page ${n} of ${of}`} />
    </div>
  );
}

export function WallPdfPages({
  pdf,
  name,
  first,
}: {
  pdf: OpenPdf;
  name: string;
  /** The picture of page 1, shown at once while the file is read. */
  first: string | undefined;
}) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [at, setAt] = useState(1);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const { doc } = pdf;
  if (!doc) {
    return (
      <>
        {/* Said above the page, where it is read before the page is taken for the whole file. */}
        {pdf.failed && (
          <span className="dw-doc-noview dw-pdf-short">
            Only the first page can be shown here. Open the original for the rest.
          </span>
        )}
        {first ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={first} alt={name} />
        ) : (
          <span className="dw-file-wait" aria-hidden="true" />
        )}
      </>
    );
  }

  const of = doc.numPages;
  return (
    <>
      <div
        ref={setRoot}
        className="dw-pdf"
        // Reached with the keyboard, so the arrow and page keys scroll it.
        tabIndex={0}
        role="group"
        aria-label={`Pages of ${name}`}
        onScroll={(e) => {
          const el = e.currentTarget;
          cancelAnimationFrame(frame.current);
          frame.current = requestAnimationFrame(() => {
            const tops = Array.from(el.children, (child) => (child as HTMLElement).offsetTop);
            setAt(pageAt(tops, el.scrollTop, el.clientHeight));
          });
        }}
      >
        {root &&
          Array.from({ length: of }, (_, i) => (
            <Page key={i} doc={doc} n={i + 1} of={of} ratio={pdf.ratio} root={root} under={i === 0 ? first : undefined} />
          ))}
      </div>
      {of > 1 && (
        <span className="dw-pdf-at" aria-live="polite">
          Page <b>{Math.min(at, of)}</b> of <b>{of}</b>
        </span>
      )}
    </>
  );
}
