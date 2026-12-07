import { passwordProblem } from "@/lib/walls/invite-link";
import { DEAD_LINK, ensureLogin, json, passwordAllowed, peek, readToken, serviceClient, take } from "@/lib/walls/link-server";

// TAKE THE LINK UP WITH A PASSWORD — one request. The login for the link's
// address is made sure of (made, or made again when it was nobody's), its
// password becomes the one typed, and the database lets the person in and
// spends the link in one transaction. The page then signs in with it.

export async function POST(req: Request) {
  const asked = await readToken(req);
  const admin = serviceClient();
  if (!asked || !admin) return json({ ok: false, error: DEAD_LINK }, 410);
  const password = typeof asked.body.password === "string" ? asked.body.password : "";
  const problem = passwordProblem(password);
  if (problem) return json({ ok: false, error: problem }, 422);

  const p = await peek(admin, asked.token).catch(() => null);
  if (!p) return json({ ok: false, error: DEAD_LINK }, 410);
  if (!passwordAllowed(p)) {
    return json({ ok: false, error: "This address already has a login. Sign in the way you always do to accept." }, 409);
  }
  try {
    const userId = await ensureLogin(admin, p, password);
    await take(admin, asked.token, userId);
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : DEAD_LINK }, 422);
  }
  return json({ ok: true, email: p.email });
}
