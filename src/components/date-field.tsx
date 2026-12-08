"use client";

// A day, and optionally a time, for any form in the app. The native inputs
// inside the app's own field: a phone opens its system picker, a desk types.
// The words are in the text face, the value in the figure face. Nothing here
// reads the clock: a caller that wants "not before today" passes `min`.
//
// The time input exists only when the caller passes onTimeChange.

import { clampToMin } from "@/lib/date-field";

export function DateField({
  value,
  onChange,
  time,
  onTimeChange,
  min,
  label,
  timeLabel = "Time (optional)",
  labelHidden = false,
  disabled = false,
  id,
}: {
  /** YYYY-MM-DD, or null for no day. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** HH:MM, or null for no time. */
  time?: string | null;
  onTimeChange?: (time: string | null) => void;
  /** YYYY-MM-DD: the earliest day the picker offers; a typed earlier day is lifted to it on leaving the field. */
  min?: string;
  label: string;
  timeLabel?: string;
  /** The labels are read by a screen reader only. */
  labelHidden?: boolean;
  disabled?: boolean;
  /** The day input's id; the time input gets `${id}-time`. */
  id?: string;
}) {
  const withTime = onTimeChange !== undefined;
  return (
    <div className="date-field" data-time={withTime || undefined}>
      <label className="date-field-part">
        <span className={labelHidden ? "sr-only" : "date-field-label"}>{label}</span>
        <input
          id={id}
          type="date"
          className="field date-field-input"
          value={value ?? ""}
          min={min}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value || null)}
          onBlur={(e) => {
            const lifted = clampToMin(e.target.value || null, min);
            if (lifted !== (e.target.value || null)) onChange(lifted);
          }}
        />
      </label>
      {withTime && (
        <label className="date-field-part">
          <span className={labelHidden ? "sr-only" : "date-field-label"}>{timeLabel}</span>
          <input
            id={id ? `${id}-time` : undefined}
            type="time"
            className="field date-field-input"
            value={time ?? ""}
            disabled={disabled}
            onChange={(e) => onTimeChange(e.target.value || null)}
          />
        </label>
      )}
    </div>
  );
}
