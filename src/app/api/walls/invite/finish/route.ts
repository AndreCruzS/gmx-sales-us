import { INVITE_COOKIE } from "@/lib/supabase/gate";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { maskEmail } from "@/lib/walls/invite-link";
import { DEAD_LINK, json, peek, readToken, serviceClient, take } from "@/lib/walls/link-server";

// CONTINUE WITH GOOGLE, step two: the person is back, signed in. Only if the
// session is the address the link was mailed to is the link taken up — for
// that login, in one transaction. Signed in as anybody else, nothing is spent
// and the page says which address the link is for.

function sessionId(accessToken: string | undefined): string | null {
  try {
    const payload = JSON.parse(Buffer.from((accessToken ?? "").split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload.session_id === "string" ? payload.session_id : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const asked = await readToken(req);
  const admin = serviceClient();
  if (!asked || !admin) return json({ ok: false, error: DEAD_LINK }, 410);

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return json({ ok: false, error: "Sign in first" }, 401);

  const p = await peek(admin, asked.token).catch(() => null);
  if (!p) return json({ ok: false, error: DEAD_LINK }, 410);
  if (user.email.toLowerCase() !== p.email) {
    return json(
      { ok: false, wrongAccount: true, signedInAs: user.email.toLowerCase(), invited: maskEmail(p.email) },
      409,
    );
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  try {
    await take(admin, asked.token, user.id, sessionId(session?.access_token));
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : DEAD_LINK }, 422);
  }
  const res = json({ ok: true });
  res.cookies.set(INVITE_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
