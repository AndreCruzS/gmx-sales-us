import { NextResponse } from "next/server";
import { deliverHelpMail } from "@/lib/openings/help-mail-send";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// THE E-MAILS OF A HELP REQUEST: "asked" to whoever answers them, "answered"
// back to the rep. The page asks right after the act; who is owed, and whether
// the caller may send it, is decided in lib/openings/help-mail-send.ts.

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const no = (status: number, error: string) => json({ sent: [], error }, status);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { helpId?: unknown; kind?: unknown } | null;
  const helpId = typeof body?.helpId === "string" ? body.helpId : "";
  if (!/^[0-9a-f-]{36}$/i.test(helpId)) return no(400, "Which request?");
  if (body?.kind !== "asked" && body?.kind !== "answered") return no(400, "Which e-mail?");

  const db = await getSupabaseServerClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return no(401, "Sign in first");
  const { status, ...said } = await deliverHelpMail({
    db,
    userId: user.id,
    helpId,
    kind: body.kind,
    origin: new URL(req.url).origin,
  });
  return json(said, status);
}
