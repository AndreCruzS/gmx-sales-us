// Display Walls — the invitation's link: the words around it.
//
// An invitation is e-mailed with a link; the link lets the owner of the
// mailbox in, by Google or with a password they set (design 2026-12-07). The
// rules are the database's (wall_link_*) and the routes'; what is here is what
// the admin reads about an invitation and what the invited person is asked.

import { shortDate } from "./format";

/** How many days a link is good for. The database's own number (wall_link_issue). */
export const LINK_DAYS = 7;

/** What is wrong with a password as typed, or null when it can be set. */
export function passwordProblem(password: string): string | null {
  if (password.length < 10) return "Choose a password of at least 10 characters";
  // The sign-in service hashes with bcrypt, which reads 72 bytes and no more.
  if (new TextEncoder().encode(password).length > 72) return "A password is 72 characters at most";
  return null;
}

/** "k…@example.com": enough to recognise one's own address, not enough to learn another's. */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  return at > 0 ? `${email[0]}…${email.slice(at)}` : "…";
}

/** Where an invitation stands: "e-mailed 7 Dec · link good until 14 Dec". */
export function invitationStateLine(
  i: { emailed_at: string | null; email_error: string | null; link_expires_at: string | null },
  now: Date = new Date(),
): string {
  if (i.email_error) return `the e-mail did not go: ${i.email_error}`;
  if (!i.emailed_at) return "not e-mailed";
  const sent = `e-mailed ${shortDate(i.emailed_at, now)}`;
  if (!i.link_expires_at) return sent;
  const until = shortDate(i.link_expires_at, now);
  return new Date(i.link_expires_at).getTime() > now.getTime()
    ? `${sent} · link good until ${until}`
    : `${sent} · link expired ${until}`;
}

export interface InviteOutcome {
  status: "added" | "invited";
  email: string;
  mailed: boolean;
  mailError: string | null;
}

/** What the admin reads after pressing Invite. An e-mail that did not go is said, never hidden. */
export function inviteOutcomeLine(o: InviteOutcome): string {
  if (o.status === "added") {
    return o.mailed
      ? `${o.email} is in Display Walls now, and was told by e-mail.`
      : `${o.email} is in Display Walls now. The e-mail telling them did not go: ${o.mailError ?? "unknown reason"}.`;
  }
  return o.mailed
    ? `The invitation was e-mailed to ${o.email}. Its link is good for ${LINK_DAYS} days.`
    : `${o.email} is invited, but the e-mail did not go: ${o.mailError ?? "unknown reason"}. Send it again from the list below.`;
}
