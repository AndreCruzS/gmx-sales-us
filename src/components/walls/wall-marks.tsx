"use client";

// THE PEN (Alex, 15 Dec 2026). A rendering with what was drawn over it, and the
// tools to draw: a pen, and a short text for a measure, because "96 in" written
// with a mouse is not read by anybody. A drawing belongs to a comment
// (wall-file-comments.tsx); until that is sent it is only on this screen.

import { useRef, useState, type PointerEvent } from "react";
import {
  MARK_TEXT_MAX,
  drawOn,
  markPath,
  markPoint,
  marksFull,
  textAnchor,
  type MarkPoint,
  type WallMark,
} from "@/lib/walls/marks";

// What is drawn and not sent yet, by FILE: a drawing is of one version. Walking
// to the next picture, or closing this one by mistake, does not lose it.
let kept: Record<string, WallMark[]> = {};
const NONE: WallMark[] = [];

export function useDraftMarks(fileId: string): [WallMark[], (next: WallMark[]) => void] {
  const [all, setAll] = useState(kept);
  return [
    all[fileId] ?? NONE,
    (next) => {
      kept = { ...kept, [fileId]: next };
      setAll(kept);
    },
  ];
}

// The picture is measured 1000 wide, whatever the screen.
const W = 1000;

function Marks({ marks, h }: { marks: readonly WallMark[]; h: number }) {
  return marks.map((m, i) =>
    m.kind === "line" ? (
      <g key={i}>
        <path className="dw-mk-edge" d={markPath(m.points, W, h)} />
        <path className="dw-mk-line" d={markPath(m.points, W, h)} />
      </g>
    ) : (
      <text key={i} className="dw-mk-text" x={m.at[0] * W} y={m.at[1] * h} textAnchor={textAnchor(m.at)}>
        {m.text}
      </text>
    ),
  );
}

export function WallMarkedPicture({
  src,
  alt,
  marks,
  draft,
  drawing,
  onDraft,
  onDone,
}: {
  src: string;
  alt: string;
  /** What the comments have drawn, as far as it is asked to be shown. */
  marks: WallMark[];
  /** What this person has drawn and not sent. */
  draft: WallMark[];
  drawing: boolean;
  onDraft: (next: WallMark[]) => void;
  onDone: () => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [tool, setTool] = useState<"pen" | "text">("pen");
  const [line, setLine] = useState<MarkPoint[]>([]);
  const [writing, setWriting] = useState<{ at: MarkPoint; left: number; top: number; text: string } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<{ id: number; points: MarkPoint[] } | null>(null);
  const h = size ? (W * size.h) / size.w : 0;
  const full = marksFull(draft);

  function pointAt(e: PointerEvent): MarkPoint | null {
    const m = svg.current?.getScreenCTM();
    if (!m || !h) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return markPoint(p.x / W, p.y / h);
  }

  function down(e: PointerEvent<SVGSVGElement>) {
    // A second finger, or the mouse's other button, draws nothing.
    if (!drawing || full || live.current || !e.isPrimary || e.button !== 0) return;
    const p = pointAt(e);
    if (!p) return;
    if (tool === "text") {
      // The box opens on the tap; without this the browser takes the focus back.
      e.preventDefault();
      if (writing) return keepText();
      const r = box.current!.getBoundingClientRect();
      setWriting({ at: p, left: e.clientX - r.left, top: e.clientY - r.top, text: "" });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    live.current = { id: e.pointerId, points: [p] };
    setLine(live.current.points);
  }
  function moved(e: PointerEvent) {
    if (live.current?.id !== e.pointerId) return;
    const p = pointAt(e);
    if (!p) return;
    live.current.points = drawOn(live.current.points, p);
    setLine(live.current.points);
  }
  function up(e: PointerEvent) {
    const done = live.current;
    if (done?.id !== e.pointerId) return;
    live.current = null;
    setLine([]);
    onDraft([...draft, { kind: "line", points: done.points }]);
  }

  function keepText() {
    if (!writing) return;
    const text = writing.text.trim();
    setWriting(null);
    if (text) onDraft([...draft, { kind: "text", at: writing.at, text }]);
  }

  return (
    <>
      {drawing && (
        <div className="dw-mk-tools" role="toolbar" aria-label="Draw on the picture">
          <button type="button" aria-pressed={tool === "pen"} onClick={() => setTool("pen")}>
            Pen
          </button>
          <button type="button" aria-pressed={tool === "text"} onClick={() => setTool("text")}>
            Text
          </button>
          <button type="button" disabled={draft.length === 0} onClick={() => onDraft(draft.slice(0, -1))}>
            Undo
          </button>
          <button type="button" className="dw-mk-done" onClick={() => {
              keepText();
              onDone();
            }}
          >
            Done
          </button>
          <span className="dw-mk-hint" aria-live="polite">
            {full
              ? "No more fits on this drawing."
              : tool === "pen"
                ? "Draw over the picture."
                : "Tap where the text goes."}
          </span>
        </div>
      )}
      <div className="dw-mk-pic" ref={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        />
        {/* As high as the picture and in its proportions, so it lies exactly
            over it even where the picture is narrower than its place. */}
        {size && (
          <svg
            ref={svg}
            className="dw-mk"
            viewBox={`0 0 ${W} ${h}`}
            data-drawing={drawing ? tool : undefined}
            aria-hidden="true"
            onPointerDown={down}
            onPointerMove={moved}
            onPointerUp={up}
            onPointerCancel={up}
          >
            {!drawing && <Marks marks={marks} h={h} />}
            <Marks marks={draft} h={h} />
            {line.length > 0 && <Marks marks={[{ kind: "line", points: line }]} h={h} />}
          </svg>
        )}
        {drawing && writing && (
          <input
            className="dw-mk-input"
            data-side={textAnchor(writing.at)}
            style={{ left: writing.left, top: writing.top }}
            aria-label="Text on the picture"
            placeholder="96 in"
            maxLength={MARK_TEXT_MAX}
            autoFocus
            value={writing.text}
            onChange={(e) => setWriting({ ...writing, text: e.target.value })}
            onBlur={keepText}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                keepText();
              } else if (e.key === "Escape") {
                // Only the text is dropped; the picture stays open.
                e.preventDefault();
                e.stopPropagation();
                setWriting(null);
              }
            }}
          />
        )}
      </div>
    </>
  );
}
