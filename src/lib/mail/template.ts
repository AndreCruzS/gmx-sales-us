// THE LOOK OF A MESSAGE FROM MAXIMO CHANNEL — one layout for every mail the
// app sends in its own name (Andre, 7 Dec: "let's create a nice visually made
// template").
//
// It is the app's own language, in what a mail client can draw: the graphite
// bar with the mark, an eyebrow in the data face, the title in the wide face
// with ONE stroke of the highlighter under it, blocks that open with a strong
// rule and carry label/value rows on hairlines, one graphite pill to press,
// a signature on the wash.
//
// WHAT A MAIL CLIENT CAN DRAW is little, and the page is built for the least
// able of them: tables for layout, every style written on its own element, no
// script, a fixed 600 px column that narrows on a phone. The three faces are
// asked for (Apple's clients load them); everywhere else the fallbacks keep
// the roles apart — a heavy sans for the title, a plain one for words, a
// monospace for labels and numbers. The mark is a picture inside the message
// (badge.ts), so it shows without the reader allowing pictures.
//
// Every message is also written as WORDS ALONE, for a client that shows no
// HTML and for the line beside the subject.

import { MAIL_BADGE_CID } from "./badge";

export interface MailRow {
  label: string;
  value: string;
  /** A number, a date, a code: set in the data face. */
  data?: boolean;
}

export interface MailSection {
  heading: string;
  rows?: MailRow[];
  /** Plain lines, one under the other: a list of documents, a sentence. */
  lines?: string[];
}

export interface MailTemplateInput {
  /** The line a mail client shows beside the subject. Not seen on the page. */
  preheader?: string;
  /** Small capitals over the title: what happened, and to what. */
  eyebrow: string;
  title: string;
  lead: string;
  /** The lead for the words-alone version, which has no title above it. */
  textLead?: string;
  sections?: MailSection[];
  cta?: { label: string; href: string };
  /** A second way in, drawn before the first: "Track the shipment". */
  cta2?: { label: string; href: string };
  /** Pictures carried INSIDE the message (smtp.ts attachments with the same cid). */
  images?: { cid: string; alt: string }[];
  /** The signature: the first line is the app's, the rest are quiet sentences. */
  footer: string[];
}

const INK = "#2b2a2a";
const GRAPHITE = "#3f3e3e";
const MUTED = "#6b6862";
const SIGNAL = "#f6ca21";
const SAND = "#e4e1db";
const PAPER = "#ffffff";
const WASH = "#f6f5f2";

const TEXT = "'IBM Plex Sans','Segoe UI',Helvetica,Arial,sans-serif";
const DATA = "'IBM Plex Mono',Consolas,Menlo,'Courier New',monospace";
const DISPLAY = "Anybody,'Arial Black','Segoe UI',Helvetica,Arial,sans-serif";

const FACES =
  "https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@125,700" +
  "&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;600&display=swap";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * What people typed, safe, with the line breaks they made. An http(s) address
 * in it (a carrier's tracking page, pasted into the instructions) is a link;
 * nothing else is, and a full stop after an address is not part of it.
 */
function prose(s: string): string {
  return esc(s)
    .replace(
      /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/g,
      (url) => `<a href="${url}" style="color:${INK};text-decoration:underline">${url}</a>`,
    )
    .replace(/\r?\n/g, "<br>");
}

const face = (family: string, size: number, weight: number, line = 1.45) =>
  `font-family:${family};font-size:${size}px;font-weight:${weight};line-height:${line}`;

const eyebrowStyle = (color: string) =>
  `${face(DATA, 11, 500, 1.4)};letter-spacing:0.14em;text-transform:uppercase;color:${color}`;

const table = (inner: string, style = "") =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"` +
  `${style ? ` style="${style}"` : ""}>${inner}</table>`;

function filled(sections: MailSection[] | undefined): MailSection[] {
  return (sections ?? []).filter((s) => (s.rows?.length ?? 0) + (s.lines?.length ?? 0) > 0);
}

function sectionHtml(s: MailSection): string {
  const rows = (s.rows ?? [])
    .map((r, i) => {
      const rule = i === 0 ? "" : `border-top:1px solid ${SAND};`;
      const value = r.data ? face(DATA, 14, 400) : face(TEXT, 15, 400);
      return (
        `<tr>` +
        `<td class="mx-label" width="170" style="${rule}padding:11px 12px 10px 0;vertical-align:top;` +
        `${face(DATA, 11, 400, 1.5)};letter-spacing:0.1em;text-transform:uppercase;color:${MUTED}">${esc(r.label)}</td>` +
        `<td class="mx-value" style="${rule}padding:9px 0;vertical-align:top;${value};color:${INK}">${prose(r.value)}</td>` +
        `</tr>`
      );
    })
    .join("");
  const lines = (s.lines ?? [])
    .map((l, i) => {
      const rule = i === 0 && !rows ? "" : `border-top:1px solid ${SAND};`;
      return `<tr><td colspan="2" style="${rule}padding:9px 0;${face(TEXT, 15, 400)};color:${INK}">${prose(l)}</td></tr>`;
    })
    .join("");
  return (
    `<tr><td class="mx-pad" style="padding:26px 36px 0">` +
    `<div style="border-top:2px solid ${GRAPHITE};padding:12px 0 4px;${eyebrowStyle(GRAPHITE)}">${esc(s.heading)}</div>` +
    table(rows + lines) +
    `</td></tr>`
  );
}

function textOf(input: MailTemplateInput): string {
  const blocks: string[][] = [[input.textLead ?? input.lead]];
  for (const s of filled(input.sections)) {
    blocks.push([
      s.heading,
      ...(s.rows ?? []).map((r) => `${r.label}: ${r.value}`),
      ...(s.lines ?? []).map((l) => `- ${l}`),
    ]);
  }
  if (input.cta2) blocks.push([`${input.cta2.label}: ${input.cta2.href}`]);
  if (input.cta) blocks.push([`${input.cta.label}: ${input.cta.href}`]);
  if (input.footer.length) blocks.push(input.footer);
  return blocks.map((b) => b.join("\n")).join("\n\n");
}

export function mailTemplate(input: MailTemplateInput): { html: string; text: string } {
  const [signature, ...quiet] = input.footer;

  const bar =
    `<tr><td class="mx-pad" style="background:${GRAPHITE};padding:14px 36px">` +
    table(
      `<tr>` +
        `<td width="40" style="vertical-align:middle">` +
        `<img src="cid:${MAIL_BADGE_CID}" width="40" height="40" alt="Maximo" ` +
        `style="display:block;border:0;outline:none;${face(DATA, 11, 500, 1)};color:${SIGNAL}"></td>` +
        `<td style="padding-left:12px;vertical-align:middle;${eyebrowStyle(PAPER)};letter-spacing:0.18em">Maximo Channel</td>` +
        `</tr>`,
    ) +
    `</td></tr>`;

  const head =
    `<tr><td class="mx-pad" style="padding:38px 36px 4px">` +
    `<div style="${eyebrowStyle(MUTED)}">${esc(input.eyebrow)}</div>` +
    `<div class="mx-title" style="margin-top:12px;${face(DISPLAY, 32, 700, 1.12)};font-stretch:125%;` +
    `letter-spacing:-0.01em;color:${GRAPHITE}">${esc(input.title)}</div>` +
    // The one stroke of the highlighter.
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px"><tr>` +
    `<td width="56" height="6" style="width:56px;height:6px;background:${SIGNAL};font-size:0;line-height:0">&nbsp;</td>` +
    `</tr></table>` +
    `<div style="margin-top:22px;${face(TEXT, 16, 400, 1.5)};color:${INK}">${prose(input.lead)}</div>` +
    `</td></tr>`;

  // The first way in is the filled pill; a second one, before it, is the same
  // shape in outline, so the page still has ONE thing that asks to be pressed.
  const pill = (c: { label: string; href: string }, filledPill: boolean) =>
    `<a href="${esc(c.href)}" style="display:inline-block;margin:0 10px 10px 0;` +
    (filledPill
      ? `background:${GRAPHITE};color:${PAPER};border:1.5px solid ${GRAPHITE};`
      : `background:${PAPER};color:${INK};border:1.5px solid ${GRAPHITE};`) +
    `text-decoration:none;${face(TEXT, 15, 600, 1.2)};padding:13px 27px;border-radius:999px">${esc(c.label)}</a>`;
  const cta =
    input.cta || input.cta2
      ? `<tr><td class="mx-pad" style="padding:32px 36px 0">` +
        (input.cta2 ? pill(input.cta2, false) : "") +
        (input.cta ? pill(input.cta, true) : "") +
        `</td></tr>`
      : "";

  // Pictures the message carries itself: seen without the reader allowing pictures.
  const images = (input.images ?? []).length
    ? `<tr><td class="mx-pad" style="padding:24px 36px 0">` +
      (input.images ?? [])
        .map(
          (im) =>
            `<img src="cid:${esc(im.cid)}" alt="${esc(im.alt)}" width="528" ` +
            `style="display:block;width:100%;max-width:528px;height:auto;margin:0 0 12px;border:1px solid ${SAND}">`,
        )
        .join("") +
      `</td></tr>`
    : "";

  const foot =
    `<tr><td style="padding:36px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>` +
    `<tr><td class="mx-pad" style="background:${WASH};border-top:1px solid ${SAND};padding:20px 36px 26px">` +
    (signature ? `<div style="${eyebrowStyle(MUTED)}">${esc(signature)}</div>` : "") +
    quiet.map((l) => `<div style="margin-top:8px;${face(TEXT, 13, 400, 1.5)};color:${MUTED}">${prose(l)}</div>`).join("") +
    `</td></tr>`;

  const html =
    `<!doctype html>` +
    `<html lang="en"><head>` +
    `<meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light only">` +
    `<meta name="supported-color-schemes" content="light only">` +
    `<title>${esc(input.title)}</title>` +
    `<style>` +
    `@import url('${FACES}');` +
    // A phone: narrower gutters, a smaller title, and a label sits OVER its value.
    `@media (max-width:620px){` +
    `.mx-pad{padding-left:22px!important;padding-right:22px!important}` +
    `.mx-title{font-size:26px!important}` +
    `.mx-label{display:block!important;width:auto!important;padding:11px 0 0!important}` +
    `.mx-value{display:block!important;border-top:0!important;padding:2px 0 10px!important}` +
    `}` +
    `</style>` +
    `</head>` +
    `<body style="margin:0;padding:0;background:${WASH}">` +
    (input.preheader
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">` +
        `${esc(input.preheader)}</div>`
      : "") +
    table(
      `<tr><td align="center" style="padding:24px 12px">` +
        `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" ` +
        `style="width:100%;max-width:600px;background:${PAPER}">` +
        bar +
        head +
        filled(input.sections).map(sectionHtml).join("") +
        images +
        cta +
        foot +
        `</table>` +
        `</td></tr>`,
      `background:${WASH}`,
    ) +
    `</body></html>`;

  return { html, text: textOf(input) };
}
