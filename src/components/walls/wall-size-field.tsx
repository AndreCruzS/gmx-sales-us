"use client";

// A SIGN PIECE'S SIZE — one field, typed the way the team writes it: "20 x 30"
// (meeting of 8 Dec: whoever orders the signs writes it that way, and the
// take-off prints it that way). It is read into its two measures, kept in
// inches, and said back. What is not two measures is said so and not saved.

import { useState } from "react";
import { parseSize, sizeLabel, sizeTyped as typed } from "@/lib/walls/measure";

export function SizeField({
  width,
  height,
  onSave,
}: {
  width: number | null;
  height: number | null;
  onSave: (v: { width_in: number | null; height_in: number | null }) => void;
}) {
  const [bad, setBad] = useState(false);
  return (
    <label className="dw-field dw-measure">
      <span className="dw-label">Size</span>
      <input
        type="text"
        className="field"
        key={`${width}-${height}`}
        defaultValue={typed(width, height)}
        placeholder="20 x 30"
        aria-invalid={bad || undefined}
        onBlur={(e) => {
          // Left as it was found: nothing to save, and nothing to complain of
          // (a piece with one side said reads "20 x", which is not yet a size).
          if (e.target.value.trim() === typed(width, height)) {
            setBad(false);
            return;
          }
          const size = parseSize(e.target.value);
          if (size === "empty") {
            setBad(false);
            if (width !== null || height !== null) onSave({ width_in: null, height_in: null });
            return;
          }
          if (size === null) {
            setBad(true);
            return;
          }
          setBad(false);
          if (size.width_in !== width || size.height_in !== height) onSave(size);
          else e.target.value = typed(width, height);
        }}
      />
      <span className="dw-measure-read" data-bad={bad || undefined}>
        {bad ? "Not a size. Type width x height, like 20 x 30 or 9ft x 2ft" : sizeLabel(width, height) || "—"}
      </span>
    </label>
  );
}
