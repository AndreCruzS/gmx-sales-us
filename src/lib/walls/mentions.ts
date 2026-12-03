// @ IN A COMMENT (Andre, 3 Dec): typing "@" offers the people on the panel.
//
// A mention is the person's name written into the comment, "@Alex Mattos" —
// the comment stays plain text, readable anywhere, and nothing new is stored.
// The same list that offers the names recognises them when the comment is
// shown. It does not notify anybody yet.

import type { WallPerson } from "./types";

/** The people a comment can call: active members of Display Walls, with a name. */
function onThePanel(people: readonly WallPerson[]): WallPerson[] {
  return people
    .filter((p) => p.is_member && p.active && !!p.full_name?.trim())
    .sort((a, b) => a.full_name!.trim().localeCompare(b.full_name!.trim()));
}

/**
 * Is the caret inside an "@…" being typed? The @ must open a word (an e-mail
 * address is not a mention), and what follows may hold a space or two, since a
 * name does; a longer run of words means the writer has moved on.
 */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const start = text.lastIndexOf("@", caret - 1);
  if (start < 0) return null;
  if (start > 0 && !/\s/.test(text[start - 1])) return null;
  const query = text.slice(start + 1, caret);
  if (query.includes("\n") || query.length > 40) return null;
  if ((query.match(/ /g) ?? []).length > 2) return null;
  return { start, query };
}

export function mentionMatches(people: readonly WallPerson[], query: string): WallPerson[] {
  const q = query.trim().toLowerCase();
  return onThePanel(people).filter((p) => p.full_name!.trim().toLowerCase().includes(q));
}

/** Replace "@que" (from `start` to the caret) by "@Full Name " and say where the caret goes. */
export function applyMention(
  text: string,
  start: number,
  caret: number,
  name: string,
): { text: string; caret: number } {
  const after = text.slice(caret);
  const written = `@${name.trim()}`;
  const gap = after.startsWith(" ") ? "" : " ";
  return { text: text.slice(0, start) + written + gap + after, caret: start + written.length + 1 };
}

export interface CommentPiece {
  text: string;
  mention: boolean;
}

/** A comment cut into text and the names of people on the panel, longest name first. */
export function splitMentions(body: string, people: readonly WallPerson[]): CommentPiece[] {
  const names = onThePanel(people)
    .map((p) => p.full_name!.trim())
    .sort((a, b) => b.length - a.length);
  const out: CommentPiece[] = [];
  let plain = "";
  let i = 0;
  while (i < body.length) {
    const opens = body[i] === "@" && (i === 0 || /\s/.test(body[i - 1]));
    const name = opens
      ? names.find((n) => {
          const next = body[i + 1 + n.length];
          return body.startsWith(n, i + 1) && (next === undefined || !/[\p{L}\p{N}]/u.test(next));
        })
      : undefined;
    if (name) {
      if (plain) out.push({ text: plain, mention: false });
      plain = "";
      out.push({ text: `@${name}`, mention: true });
      i += name.length + 1;
    } else {
      plain += body[i];
      i += 1;
    }
  }
  if (plain || out.length === 0) out.push({ text: plain, mention: false });
  return out;
}
