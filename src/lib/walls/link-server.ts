// The invitation's link — what the server routes share. SERVER ONLY.
//
// Two sides, kept apart:
//
//   THE ADMIN'S (people/invite, people/link): everything is asked AS THE
//   CALLER, so the database decides who may; the server only makes the token,
//   hands the database its hash, and sends the e-mail.
//
//   THE INVITED PERSON'S (invite/peek, accept, google, finish): there is no
//   session, so these use the server's own key — and the link is the only
//   thing that says who is asking. Nothing is done before the link is looked
//   up, and the login is made sure of only for the address the link was
//   mailed to.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { mailSettings, sendMail } from "@/lib/mail/smtp";
import { INVITE_TOKEN } from "@/lib/supabase/gate";
import { hashToken } from "./link-token";

export const noStore = { "Cache-Control": "no-store" } as const;

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: noStore });

/** The one sentence for a link that does not open — used, expired, replaced, unknown: all the same. */
export const DEAD_LINK = "This link no longer works. Ask whoever invited you to send it again.";

/** The server's own client, or null when its key is not set. */
export function serviceClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  return key && url ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

export async function readToken(req: Request): Promise<{ token: string; body: Record<string, unknown> } | null> {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const token = typeof body?.token === "string" ? body.token : "";
  return body && INVITE_TOKEN.test(token) ? { token, body } : null;
}

export interface Peeked {
  kind: "invitation" | "sign_in";
  org_id: string;
  email: string;
  full_name: string | null;
  teams: string[];
  is_admin: boolean;
  expires_at: string;
  sender: string;
  /** none: no login · nobody: a login with no place anywhere · member_here / member_elsewhere: somebody's. */
  login: "none" | "nobody" | "member_here" | "member_elsewhere";
  user_id: string | null;
}

export async function peek(admin: SupabaseClient, token: string): Promise<Peeked | null> {
  const { data, error } = await admin.rpc("wall_link_peek", { p_token_hash: hashToken(token) });
  if (error) throw new Error(error.message);
  return (data as Peeked | null) ?? null;
}

/** May the holder of this link set a password? Not on a login that is somebody's already. */
export function passwordAllowed(p: Peeked): boolean {
  return p.kind === "sign_in" || p.login === "none" || p.login === "nobody";
}

/**
 * Makes sure there is ONE login for the link's address that belongs to the
 * mailbox's owner and nobody else, and returns it.
 *
 *   no login            → one is made, its address already confirmed (the link proved it)
 *   a login of nobody's → DELETED and made again: a password change would leave its
 *                         sessions, linked sign-ins, pending address change and factors
 *                         (the database refuses the delete if it has a place anywhere)
 *   somebody's login    → left as it is; a sign-in link may give it a new password
 */
export async function ensureLogin(admin: SupabaseClient, p: Peeked, password: string | null): Promise<string> {
  const make = async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email: p.email,
      email_confirm: true,
      ...(password ? { password } : {}),
      ...(p.full_name ? { user_metadata: { full_name: p.full_name } } : {}),
    });
    if (error || !data.user) throw new Error(error?.message ?? "The login could not be made");
    return data.user.id;
  };

  if (p.login === "none" || !p.user_id) return make();
  if (p.login === "nobody") {
    const { error } = await admin.auth.admin.deleteUser(p.user_id);
    if (error) throw new Error(error.message);
    return make();
  }
  if (p.kind === "sign_in" && password) {
    const { error } = await admin.auth.admin.updateUserById(p.user_id, { password });
    if (error) throw new Error(error.message);
  }
  return p.user_id;
}

export async function take(
  admin: SupabaseClient,
  token: string,
  userId: string,
  keepSession: string | null = null,
): Promise<void> {
  const { error } = await admin.rpc("wall_link_take", {
    p_token_hash: hashToken(token),
    p_user: userId,
    p_keep_session: keepSession,
  });
  if (error) throw new Error(error.message);
}

/**
 * Sends one of the people's messages. Never throws: an invitation is kept
 * whether or not its e-mail goes, and the admin is told which.
 */
export async function sendPeopleMail(m: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo: string | null;
  /** The link in the message, for the development log below. */
  link?: string;
}): Promise<{ mailed: boolean; error: string | null }> {
  const settings = mailSettings();
  if (!settings) {
    // On a developer's machine there is no mailbox: the link is written to the
    // server's own log so the page it opens can be tried. Never in production.
    if (process.env.NODE_ENV === "development" && m.link) console.info(`[dev] link for ${m.to}: ${m.link}`);
    return { mailed: false, error: "Mail is not set up yet" };
  }
  try {
    await sendMail(settings, {
      to: [m.to],
      subject: m.subject,
      text: m.text,
      html: m.html,
      replyTo: m.replyTo ?? undefined,
    });
    return { mailed: true, error: null };
  } catch (e) {
    return { mailed: false, error: e instanceof Error ? e.message : "The mail server refused it" };
  }
}
