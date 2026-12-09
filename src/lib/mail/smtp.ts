// Mail the app sends in its own name, through a mailbox of the client's Google
// Workspace (Andre, 3 Dec: "vamos ao serviço de email pelo google"; the
// mailbox and its names were set by him on 7 Dec).
//
// SERVER ONLY. Everything is read from the environment (set in Vercel by
// Andre; never written in the repository):
//
//   EMAIL_USER   the mailbox that signs in, e.g. no-reply@maximowood.com
//   EMAIL_PASS   its password. A Google app password may be pasted the way
//                Google shows it, in four groups with spaces.
//   EMAIL_FROM   optional; the envelope: "Maximo Channel <no-reply@…>", or
//                only an address, or only a name. Without it mail goes out as
//                "Maximo Channel" from the mailbox.
//   EMAIL_HOST   optional; the server (smtp.gmail.com)
//   EMAIL_PORT   optional; 465 (encrypted from the first byte) or 587
//                (STARTTLS, which is then required). 465 when not given.
//
// Until the first two are set, mailSettings() is null and whoever asks for
// mail is told that mail is not set up — nothing is sent, nothing fails
// silently.

import nodemailer from "nodemailer";
import { MAIL_BADGE_CID, MAIL_BADGE_PNG_BASE64 } from "./badge";

export interface MailSettings {
  user: string;
  pass: string;
  fromName: string;
  fromAddress: string;
  host: string;
  port: number;
  /** Encrypted from the first byte (465). Otherwise the connection must upgrade (STARTTLS). */
  secure: boolean;
}

export interface MailMessage {
  to: string[];
  subject: string;
  text: string;
  html?: string;
  /** Where an answer goes: the person who acted, not the shared mailbox. */
  replyTo?: string;
  /** What the message carries: with a `cid` it is shown inside the page, without one it is a file to open. */
  attachments?: MailAttachment[];
}

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
  cid?: string;
}

const DEFAULT_NAME = "Maximo Channel";
const DEFAULT_HOST = "smtp.gmail.com";
const DEFAULT_PORT = 465;

/** "Name <a@b.c>", "a@b.c" or "Name": the name and the address it carries, each when it does. */
function envelope(from: string | undefined): { name?: string; address?: string } {
  const text = from?.trim() ?? "";
  if (!text) return {};
  const both = text.match(/^(.*)<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
  if (both) {
    const name = both[1].trim().replace(/^"(.*)"$/, "$1").trim();
    return { name: name || undefined, address: both[2].toLowerCase() };
  }
  return /^[^@\s]+@[^@\s]+$/.test(text) ? { address: text.toLowerCase() } : { name: text };
}

export function mailSettings(env: Record<string, string | undefined> = process.env): MailSettings | null {
  const user = env.EMAIL_USER?.trim();
  const typed = env.EMAIL_PASS?.trim();
  if (!user || !typed) return null;
  // Google shows an app password as four groups of four letters; the spaces are not part of it.
  const pass = /^([a-z]{4}\s+){3}[a-z]{4}$/i.test(typed) ? typed.replace(/\s+/g, "") : typed;
  const from = envelope(env.EMAIL_FROM);
  const port = /^\d{2,5}$/.test(env.EMAIL_PORT?.trim() ?? "") ? Number(env.EMAIL_PORT) : DEFAULT_PORT;
  return {
    user,
    pass,
    fromName: from.name ?? DEFAULT_NAME,
    fromAddress: from.address ?? user,
    host: env.EMAIL_HOST?.trim() || DEFAULT_HOST,
    port,
    secure: port === 465,
  };
}

/** How the connection is opened: never in the clear all the way. */
export function transportOptions(settings: MailSettings) {
  return {
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    requireTLS: !settings.secure,
    auth: { user: settings.user, pass: settings.pass },
    // A server that stops answering is given up on: a send that hangs would
    // hold the request until the platform kills it, with nothing written down.
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  };
}

/**
 * The message as nodemailer takes it: from the mailbox, each address once. A
 * page that shows the brand's mark (template.ts) carries the picture inside
 * the message, so it is there without the reader allowing pictures.
 */
export function composeMail(settings: MailSettings, m: MailMessage) {
  const to = [...new Set(m.to.map((a) => a.trim().toLowerCase()).filter(Boolean))];
  const mark = m.html?.includes(`cid:${MAIL_BADGE_CID}`)
    ? [
        {
          filename: "maximo.png",
          content: Buffer.from(MAIL_BADGE_PNG_BASE64, "base64"),
          contentType: "image/png",
          contentDisposition: "inline" as const,
          cid: MAIL_BADGE_CID,
        },
      ]
    : null;
  const carried = (m.attachments ?? []).map((a) => ({
    filename: a.filename,
    content: a.content,
    ...(a.contentType ? { contentType: a.contentType } : {}),
    contentDisposition: a.cid ? ("inline" as const) : ("attachment" as const),
    ...(a.cid ? { cid: a.cid } : {}),
  }));
  return {
    from: { name: settings.fromName, address: settings.fromAddress },
    to,
    subject: m.subject,
    text: m.text,
    ...(m.html ? { html: m.html } : {}),
    ...(m.replyTo ? { replyTo: m.replyTo } : {}),
    ...(mark || carried.length ? { attachments: [...(mark ?? []), ...carried] } : {}),
  };
}

/** Sends through the mail server as the mailbox. Throws with the server's own reason when it refuses. */
export async function sendMail(settings: MailSettings, m: MailMessage): Promise<void> {
  const transport = nodemailer.createTransport(transportOptions(settings));
  try {
    await transport.sendMail(composeMail(settings, m));
  } finally {
    transport.close();
  }
}
