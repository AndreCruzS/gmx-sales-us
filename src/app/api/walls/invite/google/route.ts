import { INVITE_COOKIE } from "@/lib/supabase/gate";
import { DEAD_LINK, ensureLogin, json, peek, readToken, serviceClient } from "@/lib/walls/link-server";

// CONTINUE WITH GOOGLE, step one. Nothing is spent here: somebody whose
// address turns out not to be a Google account must be able to come back and
// set a password. The login for the link's address is made sure of (so Google
// signs into THAT login, with no password anybody knows), and the link is
// remembered for ten minutes in a cookie the page's scripts cannot read, in
// case the sign-in service brings the person back to the front page instead
// of the link's.

export async function POST(req: Request) {
  const asked = await readToken(req);
  const admin = serviceClient();
  if (!asked || !admin) return json({ ok: false, error: DEAD_LINK }, 410);
  const p = await peek(admin, asked.token).catch(() => null);
  if (!p) return json({ ok: false, error: DEAD_LINK }, 410);
  try {
    await ensureLogin(admin, p, null);
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : DEAD_LINK }, 422);
  }
  const res = json({ ok: true, email: p.email });
  res.cookies.set(INVITE_COOKIE, asked.token, {
    httpOnly: true,
    secure: new URL(req.url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
