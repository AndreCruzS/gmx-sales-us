import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mailSettings, sendMail } from "@/lib/mail/smtp";
import { quietReason } from "@/lib/walls/step-mail";
import { helpMail, helpMailActor, helpMailOwed, type HelpMailFacts, type HelpMailKind } from "./help-mail";

// SENDING THE E-MAILS OF A HELP REQUEST, for the page (api/openings/help-mail)
// and for the agent (lib/mcp/tools/cards.ts). Who is owed is decided here, from
// what the database says now, so asking twice sends once.
//
// What the message says is read AS THE CALLER, who must be the person whose act
// it was. The server's own key is used only after that: for the addresses
// (none reaches the caller) and to write down that it went.

export interface HelpMailResult {
  status: number;
  /** The names of whoever it went to. */
  sent: string[];
  error?: string;
}

const no = (status: number, error: string): HelpMailResult => ({ status, sent: [], error });

export async function deliverHelpMail({
  db,
  userId,
  helpId,
  kind,
  origin,
}: {
  /** A client that acts as the person. */
  db: SupabaseClient;
  userId: string;
  helpId: string;
  kind: HelpMailKind;
  origin: string;
}): Promise<HelpMailResult> {
  const { data, error } = await db.rpc("opening_help_mail", { p_help_id: helpId });
  const facts = data as HelpMailFacts | null;
  if (error || !facts) return no(404, "That request is not one you can see");

  const ids = helpMailOwed(kind, facts);
  const actor = helpMailActor(kind, facts);
  if (ids.length === 0 || !actor) return { status: 200, sent: [] };

  const settings = mailSettings();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!settings || !key || !url) return no(503, "Mail is not set up yet");
  const admin = createClient(url, key, { auth: { persistSession: false } });

  type Row = {
    id: string;
    user_id: string;
    status: string;
    users: { email: string | null; full_name: string | null } | null;
  };
  const members = await admin
    .from("memberships")
    .select("id, user_id, status, users ( email, full_name )")
    .in("id", [...ids, actor]);
  const rows = (members.data ?? []) as unknown as Row[];
  const sender = rows.find((r) => r.id === actor);
  if (sender?.user_id !== userId) return no(403, "Not allowed");
  const told = rows.filter((r) => ids.includes(r.id) && r.status === "active" && r.users?.email);
  if (told.length === 0) return no(422, "None of the people to tell has an e-mail address on file");

  // Claimed before it is sent, so two askings at once send one.
  const column = kind === "asked" ? "asked_mail_at" : "answer_mail_at";
  const claim = await admin
    .from("opening_help")
    .update({ [column]: new Date().toISOString() })
    .eq("id", helpId)
    .is(column, null)
    .select("id");
  if (claim.error) return no(500, "The e-mail could not be written down, so it was not sent");
  if ((claim.data ?? []).length === 0) return { status: 200, sent: [] };

  try {
    await sendMail(settings, {
      to: told.map((r) => r.users!.email!),
      ...helpMail(kind, facts, origin),
      replyTo: sender.users?.email ?? undefined,
    });
  } catch (e) {
    await admin.from("opening_help").update({ [column]: null }).eq("id", helpId);
    return no(502, `The mail server refused it: ${quietReason(e)}`);
  }
  return { status: 200, sent: told.map((r) => r.users?.full_name?.trim() || "Someone") };
}
