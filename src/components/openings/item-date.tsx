"use client";

// Under an open item of an opening with a rep: a quiet "Set a date" (or
// "Change date" when the item already has its task). Pressing it opens the
// date field: the day is needed, the time is not, and nothing before today.
// Save gives the item that day through the database, which makes the task or
// moves it; the page reads the board again. A refusal is shown where a tick's
// is, and the editor stays open with what was typed.

import { useState } from "react";
import { DateField } from "@/components/date-field";
import { isIsoDate, todayIso } from "@/lib/date-field";
import { dateAction, dueDraft } from "@/lib/openings/view";
import type { BoardItem } from "@/lib/openings/types";

export type SaveDate = (itemId: string, date: string, time: string | null) => Promise<boolean>;

export function ItemDate({ item, now, onSave }: { item: BoardItem; now: Date; onSave: SaveDate }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const min = todayIso(now);
  const ready = isIsoDate(date) && date >= min && !busy;

  function start() {
    const draft = dueDraft(item);
    setDate(draft.date);
    setTime(draft.time);
    setOpen(true);
  }

  async function save() {
    if (!ready || !isIsoDate(date)) return;
    setBusy(true);
    const ok = await onSave(item.id, date, time);
    setBusy(false);
    if (ok) setOpen(false);
  }

  if (!open) {
    return (
      <button type="button" className="op-date-link" aria-expanded={false} onClick={start}>
        {dateAction(item)}
      </button>
    );
  }
  return (
    <div className="op-date-edit" role="group" aria-label={`${dateAction(item)}: ${item.label}`}>
      <DateField
        id={`due-${item.id}`}
        label="Due date"
        value={date}
        onChange={setDate}
        time={time}
        onTimeChange={setTime}
        min={min}
        disabled={busy}
      />
      <div className="op-date-actions">
        <button type="button" className="btn-secondary" disabled={!ready} onClick={() => void save()}>
          Save
        </button>
        <button type="button" className="btn-quiet op-date-cancel" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
