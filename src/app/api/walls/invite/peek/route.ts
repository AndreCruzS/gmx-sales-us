import { getSupabaseServerClient } from "@/lib/supabase/server";
import { DEAD_LINK, json, passwordAllowed, peek, readToken, serviceClient } from "@/lib/walls/link-server";

// WHAT IS THIS LINK FOR? Asked by the link's page when it opens. Spends
// nothing: mail scanners open links on their own. A link that does not open
// gets one sentence, whatever the reason, so the page tells a stranger nothing.

export async function POST(req: Request) {
  const asked = await readToken(req);
  const admin = serviceClient();
  if (!asked || !admin) return json({ ok: false, error: DEAD_LINK });
  const p = await peek(admin, asked.token).catch(() => null);
  if (!p) return json({ ok: false, error: DEAD_LINK });

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const signedInAs = user?.email?.toLowerCase() ?? null;
  return json({
    ok: true,
    kind: p.kind,
    email: p.email,
    sender: p.sender,
    teams: p.teams,
    isAdmin: p.is_admin,
    expiresAt: p.expires_at,
    passwordAllowed: passwordAllowed(p),
    signedInAs,
    isYou: signedInAs !== null && signedInAs === p.email,
  });
}
