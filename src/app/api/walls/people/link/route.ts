import { getSupabaseServerClient } from "@/lib/supabase/server";
import { hashToken, newToken } from "@/lib/walls/link-token";
import { json, sendPeopleMail } from "@/lib/walls/link-server";
import { invitationMail, signInLinkMail } from "@/lib/walls/people-mail";

// SEND IT AGAIN, or SEND A SIGN-IN LINK. A new link is made for an open
// invitation (the older one stops working that moment) or for a wall-only
// person who forgot their password, and e-mailed. As the caller: the database
// decides who may (wall_link_issue).

type Issued = { link_id: string; kind: "invitation" | "sign_in"; email: string; teams: string[]; is_admin: boolean; expires_at: string; sender: string; sender_email: string | null };

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const invitationId = typeof body?.invitationId === "string" ? body.invitationId : null;
  const membershipId = typeof body?.membershipId === "string" ? body.membershipId : null;
  if ((invitationId === null) === (membershipId === null)) return json({ error: "Which person?" }, 400);

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: "Sign in first" }, 401);

  const token = newToken();
  const issued = await supabase.rpc("wall_link_issue", {
    p_kind: invitationId ? "invitation" : "sign_in",
    p_target: (invitationId ?? membershipId) as string,
    p_token_hash: hashToken(token),
  });
  if (issued.error) return json({ error: issued.error.message }, issued.error.code === "42501" ? 403 : 422);
  const l = issued.data as Issued;
  const link = `${new URL(req.url).origin}/invite/${token}`;
  const mail =
    l.kind === "invitation"
      ? invitationMail({ sender: l.sender, email: l.email, teams: l.teams, isAdmin: l.is_admin, link, expiresAt: l.expires_at })
      : signInLinkMail({ sender: l.sender, link, expiresAt: l.expires_at });
  const sent = await sendPeopleMail({ to: l.email, ...mail, replyTo: l.sender_email, link });
  await supabase.rpc("wall_link_mailed", { p_link_id: l.link_id, p_error: sent.error ?? "" });
  return json({ email: l.email, mailed: sent.mailed, mailError: sent.error });
}
