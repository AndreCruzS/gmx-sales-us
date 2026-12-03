// Mail the app sends in its own name, through the shared Google Workspace
// mailbox (Andre, 3 Dec: "vamos ao serviço de email pelo google" — a mailbox
// such as channel@maximowood.com, with an app password generated for it).
//
// SERVER ONLY. The mailbox and its app password are read from the environment
// (set in Vercel by Andre; never written in the repository):
//
//   CHANNEL_MAIL_USER           the mailbox, e.g. channel@maximowood.com
//   CHANNEL_MAIL_APP_PASSWORD   its Google app password (the four groups Google
//                               shows may be pasted with their spaces)
//   CHANNEL_MAIL_FROM_NAME      optional; the name on the envelope
//
// Until both of the first two are set, mailSettings() is null and whoever asks
// for mail is told that mail is not set up — nothing is sent, nothing fails
// silently.

import nodemailer from "nodemailer";

export interface MailSettings {
  user: string;
  pass: string;
  fromName: string;
}

export interface MailMessage {
  to: string[];
  subject: string;
  text: string;
  html?: string;
  /** Where an answer goes: the person who acted, not the shared mailbox. */
  replyTo?: string;
}

export function mailSettings(env: Record<string, string | undefined> = process.env): MailSettings | null {
  const user = env.CHANNEL_MAIL_USER?.trim();
  const pass = env.CHANNEL_MAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return null;
  return { user, pass, fromName: env.CHANNEL_MAIL_FROM_NAME?.trim() || "Maximo Channel" };
}

/** The message as nodemailer takes it: from the mailbox, each address once. */
export function composeMail(settings: MailSettings, m: MailMessage) {
  const to = [...new Set(m.to.map((a) => a.trim().toLowerCase()).filter(Boolean))];
  return {
    from: { name: settings.fromName, address: settings.user },
    to,
    subject: m.subject,
    text: m.text,
    ...(m.html ? { html: m.html } : {}),
    ...(m.replyTo ? { replyTo: m.replyTo } : {}),
  };
}

/** Sends through Google's SMTP as the mailbox. Throws with Google's own reason when it refuses. */
export async function sendMail(settings: MailSettings, m: MailMessage): Promise<void> {
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: settings.user, pass: settings.pass },
  });
  try {
    await transport.sendMail(composeMail(settings, m));
  } finally {
    transport.close();
  }
}
