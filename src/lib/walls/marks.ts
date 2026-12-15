// THE PEN (Alex, 15 Dec 2026: "uma caneta ... desenhar de cima, pra dizer,
// olha, isso aqui tem medida tal"). What is drawn over a rendering: lines and
// short texts, every point a fraction of the picture's width and height, so a
// drawing sits in the same place on a phone and on a desk. The picture's own
// file is never touched.

/** Across and down the picture, each from 0 to 1. */
export type MarkPoint = [number, number];
export type WallMark =
  | { kind: "line"; points: MarkPoint[] }
  | { kind: "text"; at: MarkPoint; text: string };

/** A text on the picture is a measure or a word; more than that goes in the comment. */
export const MARK_TEXT_MAX = 30;
// Within what the database takes (200 marks, 300,000 characters).
const MARKS_MAX = 200;
const POINTS_MAX = 8000;
/** Closer than this to the point before, a point adds nothing to the line. */
const STEP = 0.002;

const unit = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000;
export const markPoint = (x: number, y: number): MarkPoint => [unit(x), unit(y)];

/** The line with one more point, or the same line when the hand has hardly moved. */
export function drawOn(points: MarkPoint[], p: MarkPoint): MarkPoint[] {
  const last = points[points.length - 1];
  if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < STEP) return points;
  return [...points, p];
}

/** Nothing more fits on this drawing. */
export function marksFull(marks: readonly WallMark[]): boolean {
  const points = marks.reduce((n, m) => n + (m.kind === "line" ? m.points.length : 1), 0);
  return marks.length >= MARKS_MAX || points >= POINTS_MAX;
}

/** A line as an SVG path in a picture `w` wide and `h` high. One point is a dot. */
export function markPath(points: readonly MarkPoint[], w: number, h: number): string {
  const at = ([x, y]: MarkPoint) => `${+(x * w).toFixed(1)} ${+(y * h).toFixed(1)}`;
  if (points.length === 0) return "";
  if (points.length === 1) return `M${at(points[0])}h0.01`;
  return `M${points.map(at).join("L")}`;
}

/** A text past the middle is written towards the middle, so it stays on the picture. */
export function textAnchor(at: MarkPoint): "start" | "end" {
  return at[0] > 0.5 ? "end" : "start";
}
