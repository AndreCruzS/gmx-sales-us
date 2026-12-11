import { buildPage, type RawPage } from "@/lib/walls/approval-server";
import { DEAD_LINK, json, readToken, serviceClient } from "@/lib/walls/link-server";
import { hashToken } from "@/lib/walls/link-token";

// THE APPROVAL PAGE, BY A PERSONAL LINK. There is no session: the link is the
// only thing that says who is asking, and it is looked up on every request.
// Unknown, replaced, its person removed: one sentence, whatever the reason.

export async function POST(req: Request) {
  const input = await readToken(req);
  if (!input) return json({ error: DEAD_LINK }, 404);
  const admin = serviceClient();
  if (!admin) return json({ error: "The page is not set up yet." }, 503);
  const { data, error } = await admin.rpc("wall_approval_guest_peek", { p_token_hash: hashToken(input.token) });
  if (error) return json({ error: "The page could not be loaded. Try again." }, 500);
  if (!data) return json({ error: DEAD_LINK }, 404);
  try {
    return json({ page: await buildPage(admin, data as RawPage) });
  } catch {
    return json({ error: "The page could not be loaded. Try again." }, 500);
  }
}
