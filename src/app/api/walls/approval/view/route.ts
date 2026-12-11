import { getSupabaseServerClient } from "@/lib/supabase/server";
import { buildPage, type RawPage } from "@/lib/walls/approval-server";
import { json, serviceClient } from "@/lib/walls/link-server";

// THE SAME PAGE FOR THE TEAM, by the project. What it holds is asked AS THE
// CALLER, so the database decides who may; the server's key only signs the
// files' addresses, for the files that answer names.

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { wallId?: unknown } | null;
  const wallId = typeof body?.wallId === "string" ? body.wallId : "";
  if (!/^[0-9a-f-]{36}$/i.test(wallId)) return json({ error: "Which wall?" }, 400);
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: "Sign in first" }, 401);
  const { data, error } = await supabase.rpc("wall_approval_view", { p_wall_id: wallId });
  if (error || !data) return json({ error: "That wall is not one you can see" }, 404);
  const admin = serviceClient();
  if (!admin) return json({ error: "The page is not set up yet." }, 503);
  try {
    return json({ page: await buildPage(admin, data as RawPage) });
  } catch {
    return json({ error: "The page could not be loaded. Try again." }, 500);
  }
}
