"use client";

// A MEASURE — one field, kept in INCHES.
//
// Type it as the tape reads — 115, 115", 9' 7", 20ft — and the field says
// back what it understood, inches with feet beside them. It saves when it is
// left; what is not a measure is said so and not saved. Used wherever the
// module takes a measure: a surface's width, height and depth (step 2), a
// sign piece's width and height (step 6).

import { useState } from "react";
import { formatMeasure, parseMeasure } from "@/lib/walls/measure";

export function MeasureField({
  label,
  value,
  onSave,
}: {
  label: string;
  value: number | null;
  onSave: (v: number | null) => void;
}) {
  const [bad, setBad] = useState(false);
  return (
    <label className="dw-field dw-measure">
      <span className="dw-label">{label}</span>
      <input
        type="text"
        className="field"
        key={String(value)}
        defaultValue={value ?? ""}
        placeholder={`115 or 9' 7"`}
        aria-invalid={bad || undefined}
        onBlur={(e) => {
          const text = e.target.value.trim();
          if (text === "") {
            setBad(false);
            if (value !== null) onSave(null);
            return;
          }
          const inches = parseMeasure(text);
          if (inches === null) {
            setBad(true);
            return;
          }
          setBad(false);
          if (inches !== value) onSave(inches);
          else e.target.value = String(value);
        }}
      />
      <span className="dw-measure-read" data-bad={bad || undefined}>
        {bad ? `Not a measure. Try 115 or 9' 7"` : formatMeasure(value)}
      </span>
    </label>
  );
}
