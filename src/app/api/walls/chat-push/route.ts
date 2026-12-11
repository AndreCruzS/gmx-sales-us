import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import webpush from "web-push";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { chatPush, deviceGone } from "@/lib/walls/push";

// A NOTIFICATION ON THE DEVICE for whoever a chat message calls (Andre, 11 Dec
// 2026). The browser that sent the message asks for it, once the message is
// kept.
//
// What the caller may know is read AS THE CALLER: the message (a module member
// of the organisation, or nothing), and it must be the caller's own. Two
// things need the server's own key and happen only after that: stamping the
// message as pushed (so asking twice pushes once) and reading the devices of
// the people called (a device's address is its owner's alone).
//
// Nothing is pushed to the writer, to somebody the message does not call, or
// for a message already pushed. A device the push service says is gone is
// forgotten.

export const runtime = "nodejs";

const say = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { messageId?: unknown } | null;
  const messageId = typeof body?.messageId === "string" ? body.messageId : "";
  if (!/^[0-9a-f-]{36}$/i.test(messageId)) return say(400, { sent: 0, error: "Which message?" });

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return say(401, { sent: 0, error: "Sign in first" });

  // As the caller.
  const [msgRes, meRes] = await Promise.all([
    supabase
      .from("wall_chat_messages")
      .select("id, org_id, wall_id, author_id, body, mentions")
      .eq("id", messageId)
      .maybeSingle(),
    supabase.rpc("wall_me"),
  ]);
  const msg = msgRes.data as {
    id: string;
    org_id: string;
    wall_id: string;
    author_id: string;
    body: string;
    mentions: string[] | null;
  } | null;
  const me = meRes.data as { membership_id: string | null } | null;
  if (!msg || !me?.membership_id) return say(404, { sent: 0, error: "That message is not one you can see" });
  if (msg.author_id !== me.membership_id) return say(403, { sent: 0, error: "That message is not yours" });
  const called = (msg.mentions ?? []).filter((id) => id !== msg.author_id);
  if (called.length === 0) return say(200, { sent: 0 });

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!publicKey || !privateKey || !key || !url) return say(200, { sent: 0, off: true });
  const admin = createClient(url, key, { auth: { persistSession: false } });

  // Once: whoever stamps the message pushes it.
  const claim = await admin
    .from("wall_chat_messages")
    .update({ pushed_at: new Date().toISOString() })
    .eq("id", msg.id)
    .is("pushed_at", null)
    .select("id");
  if (claim.error) return say(500, { sent: 0, error: "The notification could not be sent" });
  if ((claim.data ?? []).length === 0) return say(200, { sent: 0, already: true });

  const [subsRes, wallRes, authorRes] = await Promise.all([
    admin
      .from("wall_push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("org_id", msg.org_id)
      .in("membership_id", called),
    admin.from("walls").select("code, accounts!walls_account_id_fkey ( name )").eq("id", msg.wall_id).maybeSingle(),
    admin.from("memberships").select("users ( full_name )").eq("id", msg.author_id).maybeSingle(),
  ]);
  const subs = (subsRes.data ?? []) as { id: string; endpoint: string; p256dh: string; auth: string }[];
  if (subs.length === 0) return say(200, { sent: 0 });
  const wall = wallRes.data as { code: string | null; accounts: { name: string | null } | null } | null;
  const author = (authorRes.data as { users: { full_name: string | null } | null } | null)?.users?.full_name ?? "";

  const payload = JSON.stringify(
    chatPush({ author, code: wall?.code ?? null, name: wall?.accounts?.name ?? null, body: msg.body, wallId: msg.wall_id }),
  );
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://sales.gmxgroup.com", publicKey, privateKey);

  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          TTL: 60 * 60 * 24,
          urgency: "high",
        });
        sent += 1;
      } catch (e) {
        if (deviceGone((e as { statusCode?: number })?.statusCode)) gone.push(s.id);
      }
    }),
  );
  if (gone.length > 0) await admin.from("wall_push_subscriptions").delete().in("id", gone);
  return say(200, { sent, forgotten: gone.length });
}
