import { getSupabaseServerClient } from "@/lib/supabase/server";
import { guestInviteMail } from "@/lib/walls/approval-mail";
import type { GuestRole, InviteResult } from "@/lib/walls/approval-page";
import type { RawPage } from "@/lib/walls/approval-server";
import { json, sendPeopleMail, serviceClient } from "@/lib/walls/link-server";
import { hashToken, newToken } from "@/lib/walls/link-token";

// A FRESH LINK, BY E-MAIL, to each invited person the sender ticked. Every
// link is asked for AS THE CALLER: the database decides who may invite, keeps
// only the link's hash, and the link before it stops working. The link itself
// is in the e-mail and nowhere else: it is never answered to the browser.

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { wallId?: unknown; guestIds?: unknown } | null;
  const wallId = typeof body?.wallId === "string" ? body.wallId : "";
  const ids = Array.isArray(body?.guestIds) ? body.guestIds.filter((x): x is string => typeof x === "string") : [];
  if (!/^[0-9a-f-]{36}$/i.test(wallId)) return json({ results: [], error: "Which wall?" }, 400);
  if (ids.length === 0 || ids.length > 30 || ids.some((i) => !/^[0-9a-f-]{36}$/i.test(i))) {
    return json({ results: [], error: "Who is told?" }, 400);
  }

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ results: [], error: "Sign in first" }, 401);

  const [pageRes, meRes] = await Promise.all([
    supabase.rpc("wall_approval_view", { p_wall_id: wallId }),
    supabase.rpc("wall_me"),
  ]);
  const page = pageRes.data as RawPage | null;
  if (pageRes.error || !page) return json({ results: [], error: "That wall is not one you can see" }, 404);
  const me = (meRes.data as { membership_id: string | null } | null)?.membership_id ?? null;

  // The sender's own name and address, for the message and its reply.
  let sender = "Someone at Maximo";
  let replyTo: string | null = null;
  const admin = serviceClient();
  if (admin && me) {
    const { data } = await admin.from("memberships").select("users ( email, full_name )").eq("id", me).maybeSingle();
    const u = (data as unknown as { users: { email: string | null; full_name: string | null } | null } | null)?.users;
    sender = u?.full_name?.trim() || sender;
    replyTo = u?.email ?? null;
  }

  const waiting = [...page.rounds].reverse().find((r) => r.answer === null) ?? null;
  const origin = new URL(req.url).origin;
  const results: InviteResult[] = [];
  for (const id of [...new Set(ids)]) {
    const token = newToken();
    const linked = await supabase.rpc("wall_approval_guest_link", { p_guest_id: id, p_token_hash: hashToken(token) });
    const g = linked.data as { name: string; email: string; role: GuestRole; wall_id: string } | null;
    if (linked.error || !g || g.wall_id !== wallId) {
      results.push({ id, name: g?.name ?? "Somebody", mailed: false, error: linked.error?.message ?? "Not invited to this project" });
      continue;
    }
    const link = `${origin}/approval/${token}`;
    const mail = guestInviteMail({
      sender,
      role: g.role,
      wall: { code: page.wall.code, account_name: page.wall.account_name },
      round: waiting
        ? { round_no: waiting.round_no, files: waiting.files.length, drawings: waiting.drawings.length }
        : null,
      link,
    });
    const went = await sendPeopleMail({ to: g.email, ...mail, replyTo, link });
    await supabase.rpc("wall_approval_guest_mailed", { p_guest_id: id, p_error: went.mailed ? null : went.error });
    results.push({ id, name: g.name, mailed: went.mailed, error: went.error });
  }
  return json({ results });
}
