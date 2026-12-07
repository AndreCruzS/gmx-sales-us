import { getSupabaseServerClient } from "@/lib/supabase/server";
import { hashToken, newToken } from "@/lib/walls/link-token";
import { json, sendPeopleMail } from "@/lib/walls/link-server";
import { addedMail, invitationMail } from "@/lib/walls/people-mail";

// INVITE SOMEBODY, AND TELL THEM (design 2026-12-07). Everything is asked as
// the caller: the database decides who may invite (wall_invite), makes the
// invitation or adds the person at once, and keeps the hash of the link this
// route makes. The link itself goes into the e-mail and nowhere else. If the
// e-mail does not go the invitation stands, and the answer says why.

type Issued = { link_id: string; email: string; teams: string[]; is_admin: boolean; expires_at: string; sender: string; sender_email: string | null };
type Added = { email: string; teams: string[]; is_admin: boolean; sender: string; sender_email: string | null };

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const email = typeof body?.email === "string" ? body.email : "";
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: "Sign in first" }, 401);

  const invited = await supabase.rpc("wall_invite", {
    p_email: email,
    p_full_name: typeof body?.fullName === "string" ? body.fullName : "",
    p_team_ids: Array.isArray(body?.teamIds) ? (body.teamIds as string[]) : [],
    p_is_admin: body?.isAdmin === true,
  });
  if (invited.error) return json({ error: invited.error.message }, invited.error.code === "42501" ? 403 : 422);
  const res = invited.data as { status: "added" | "invited"; invitation_id?: string; membership_id?: string };
  const origin = new URL(req.url).origin;

  if (res.status === "added") {
    const ctx = await supabase.rpc("wall_added_mail", { p_membership_id: res.membership_id as string });
    if (ctx.error) return json({ status: "added", email, mailed: false, mailError: ctx.error.message });
    const a = ctx.data as Added;
    const sent = await sendPeopleMail({
      to: a.email,
      ...addedMail({ sender: a.sender, teams: a.teams, isAdmin: a.is_admin, link: `${origin}/walls` }),
      replyTo: a.sender_email,
    });
    await supabase.rpc("wall_added_mail", { p_membership_id: res.membership_id as string, p_outcome: sent.error ?? "" });
    return json({ status: "added", email: a.email, mailed: sent.mailed, mailError: sent.error });
  }

  const token = newToken();
  const issued = await supabase.rpc("wall_link_issue", {
    p_kind: "invitation",
    p_target: res.invitation_id as string,
    p_token_hash: hashToken(token),
  });
  if (issued.error) return json({ status: "invited", email, mailed: false, mailError: issued.error.message });
  const l = issued.data as Issued;
  const link = `${origin}/invite/${token}`;
  const sent = await sendPeopleMail({
    to: l.email,
    ...invitationMail({ sender: l.sender, email: l.email, teams: l.teams, isAdmin: l.is_admin, link, expiresAt: l.expires_at }),
    replyTo: l.sender_email,
    link,
  });
  await supabase.rpc("wall_link_mailed", { p_link_id: l.link_id, p_error: sent.error ?? "" });
  return json({ status: "invited", email: l.email, mailed: sent.mailed, mailError: sent.error });
}
