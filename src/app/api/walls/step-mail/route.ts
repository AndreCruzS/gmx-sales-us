import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { mailSettings, sendMail } from "@/lib/mail/smtp";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { waitingRound } from "@/lib/walls/approval";
import {
  changesMail,
  changesOwed,
  givenMail,
  ownerOwed,
  ordersHanded,
  quietReason,
  renderingsHanded,
  turnMail,
  turnOwed,
  whatStarted,
} from "@/lib/walls/step-mail";
import type { WallDetail, WallEvent, WallPerson, WallStepDef } from "@/lib/walls/types";
import { owedGiven, turnAudience } from "@/lib/walls/with";

// THE E-MAILS THAT TELL A PERSON SOMETHING IS THEIRS (meeting of 8 Dec 2026).
//
//   given   — the step is with you: whoever is with the step and was never told.
//   turn    — your step started: whoever is with it, or its team when nobody is.
//   owner   — the project is yours.
//   changes — the dealer asked for changes: the dealer's words, to whoever has
//             Design & Rendering, which the request opened again (9 Dec).
//
// The page asks right after the act that owes the e-mail (confirming who a
// step is with; completing, skipping or starting a step; naming an owner;
// recording the dealer's request).
// This route decides AGAIN who is owed, from what the database says now, so
// asking twice sends once and asking for nothing sends nothing.
//
// Everything the caller is allowed to know is read AS THE CALLER (the project,
// its history, the people's names). Two things need the server's own key and
// happen only after that: reading the recipients' addresses (no address ever
// reaches a browser in this module) and writing down who was told (clients
// cannot write the history, nor `told_at`).

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const no = (status: number, error: string) => json({ sent: [], error }, status);

type Kind = "given" | "turn" | "owner" | "changes";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { wallId?: unknown; stepNo?: unknown; kind?: unknown } | null;
  const wallId = typeof body?.wallId === "string" ? body.wallId : "";
  const kind = body?.kind as Kind;
  const stepNo = typeof body?.stepNo === "number" && Number.isInteger(body.stepNo) ? body.stepNo : null;
  if (!/^[0-9a-f-]{36}$/i.test(wallId)) return no(400, "Which wall?");
  if (kind !== "given" && kind !== "turn" && kind !== "owner" && kind !== "changes") return no(400, "Which e-mail?");
  if ((kind === "given" || kind === "turn") && stepNo === null) return no(400, "Which step?");

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return no(401, "Sign in first");

  // As the caller: a member of the module sees the project, or nothing.
  const [detailRes, meRes, defsRes, eventsRes, peopleRes] = await Promise.all([
    supabase.rpc("wall_detail", { p_wall_id: wallId }),
    supabase.rpc("wall_me"),
    supabase.from("wall_step_definitions").select("step_no, key, name, team_id, sla_days").order("step_no"),
    supabase
      .from("wall_events")
      .select("id, wall_id, step_no, kind, params, actor_id, created_at, seq")
      .eq("wall_id", wallId)
      .order("seq", { ascending: false })
      .limit(1000),
    supabase.rpc("wall_people"),
  ]);
  const detail = detailRes.data as WallDetail | null;
  if (detailRes.error || !detail) return no(404, "That wall is not one you can see");
  const me = (meRes.data as { membership_id: string | null } | null)?.membership_id ?? null;
  if (!me) return no(403, "You are not in Display Walls");
  const defs = (defsRes.data ?? []) as WallStepDef[];
  const events = (eventsRes.data ?? []) as WallEvent[];
  const people = (peopleRes.data ?? []) as WallPerson[];
  // The dealer's request is always about Design & Rendering, whatever was asked for.
  const def =
    (kind === "changes" ? defs.find((d) => d.key === "renderings") : defs.find((d) => d.step_no === stepNo)) ?? null;
  const step = (def && detail.steps.find((s) => s.step_no === def.step_no)) ?? null;
  if (kind !== "owner" && (!def || !step)) return no(404, "This wall has no such step");

  const now = Date.now();
  const nobody = () => json({ sent: [], nobody: true });

  // Who is owed, by what the database says now.
  let ids: string[] = [];
  let toTeam = false;
  let started: WallEvent | null = null;
  let asked: WallEvent | null = null;
  if (kind === "given") {
    ids = owedGiven(step!, me);
  } else if (kind === "changes") {
    asked = changesOwed(events, me, now);
    if (!asked) return nobody();
    const audience = turnAudience(step!, def!, people, me);
    ids = audience.ids;
    toTeam = audience.team;
  } else if (kind === "owner") {
    if (!ownerOwed(events, detail.wall, me, now)) return nobody();
    ids = [detail.wall.owner_id!];
  } else {
    started = turnOwed(events, stepNo!, me, now);
    if (!started) return nobody();
    // Shipping COMPLETED sends its own alert to the people with Installation;
    // they are not told twice. With nobody on Installation that alert reaches
    // none of its people, so its team is told here; and a Shipping that was
    // skipped sends no alert at all.
    const shipNo = defs.find((d) => d.key === "shipping")?.step_no;
    const closed = events.find(
      (e) => e.seq < started!.seq && e.actor_id === me && (e.kind === "step_completed" || e.kind === "step_skipped"),
    );
    if (
      def!.key === "installation" &&
      step!.people.length > 0 &&
      started.params.auto === true &&
      closed?.step_no === shipNo &&
      closed?.kind === "step_completed"
    ) {
      return nobody();
    }
    // Whoever is with it; with nobody on it, its team. Who is on a team is the
    // module's own knowledge (the people's page shows it): read as the caller.
    const audience = turnAudience(step!, def!, people, me);
    ids = audience.ids;
    toTeam = audience.team;
  }

  const settings = mailSettings();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const ready = settings && key && url;
  if (ids.length === 0) return nobody();
  if (!ready) return no(503, "Mail is not set up yet");
  const admin = createClient(url, key, { auth: { persistSession: false } });

  const [wallRow, memberRows] = await Promise.all([
    admin.from("walls").select("org_id").eq("id", wallId).maybeSingle(),
    admin.from("memberships").select("id, org_id, status, users ( email, full_name )").in("id", [...ids, me]),
  ]);
  const orgId = (wallRow.data as { org_id: string } | null)?.org_id;
  if (!orgId) return no(404, "That wall is not one you can see");
  type Row = { id: string; org_id: string; status: string; users: { email: string | null; full_name: string | null } | null };
  const rows = ((memberRows.data ?? []) as unknown as Row[]).filter((r) => r.org_id === orgId);
  const person = (id: string) => rows.find((r) => r.id === id) ?? null;
  const told = ids.map(person).filter((r): r is Row => !!r && r.status === "active" && !!r.users?.email);
  if (told.length === 0) return no(422, "None of the people to tell has an e-mail address on file");

  const sender = person(me);
  const senderName = sender?.users?.full_name?.trim() || "Someone";
  const link = `${new URL(req.url).origin}/walls/${wallId}`;
  const step1Open = (() => {
    const first = detail.steps.find((s) => s.step_no === 1);
    return !!first && first.status !== "completed" && first.status !== "skipped";
  })();
  // The owner is with Dealer Approval too while it is not closed (she talks to
  // the dealer): her e-mail says so, only when it is true of this project.
  const approvalDef = defs.find((d) => d.key === "approval") ?? null;
  const approvalStep = detail.steps.find((s) => s.step_no === approvalDef?.step_no) ?? null;
  const ownerHasApproval =
    !!approvalDef &&
    !!approvalStep &&
    approvalStep.status !== "completed" &&
    approvalStep.status !== "skipped" &&
    approvalStep.people.some((p) => p.id === detail.wall.owner_id);
  const also = ownerHasApproval ? `${approvalDef!.step_no} · ${approvalDef!.name}` : null;

  const replyTo = sender?.users?.email ?? undefined;
  const sent: Row[] = [];
  let refused: string | null = null;
  // What could not be written down after a send that DID go: said to the page,
  // because the next asking would otherwise tell the same people again.
  let unrecorded: string | null = null;
  const mark = async (ids2: string[], no: number) => {
    const res = await admin
      .from("wall_step_people")
      .update({ told_at: new Date().toISOString() })
      .eq("wall_id", wallId)
      .eq("step_no", no)
      .in("membership_id", ids2)
      .is("told_at", null);
    if (res.error) unrecorded = res.error.message;
  };

  if (kind === "turn" || kind === "changes") {
    // The same words for everybody: ONE message, so it goes to all or to none,
    // and the line that says it went can never be half true.
    const mail =
      kind === "changes"
        ? changesMail({
            wall: detail.wall,
            stepNo: def!.step_no,
            stepName: def!.name,
            who: senderName,
            round: Number(asked!.params.round ?? 0),
            words: String(asked!.params.words ?? ""),
            toTeam,
            link,
          })
        : turnMail({
            wall: detail.wall,
            stepNo: def!.step_no,
            stepName: def!.name,
            because: whatStarted(events, started!, defs, people),
            toTeam,
            link,
            // Production is handed the print orders: the numbers it asks the print
            // shop by. Dealer Approval is handed the round: what was sent.
            handed:
              def!.key === "production"
                ? ordersHanded(detail.wall.code, detail.orders ?? [])
                : def!.key === "approval"
                  ? renderingsHanded(waitingRound(detail.rounds ?? []))
                  : null,
          });
    try {
      await sendMail(settings, { to: told.map((r) => r.users!.email!), ...mail, replyTo });
      sent.push(...told);
    } catch (e) {
      refused = `The mail server refused it: ${quietReason(e)}`;
    }
  } else {
    // One message a person (the owner's says something the others' does not),
    // and each person is written down as told the moment her message goes: a
    // send that hangs later never costs the ones before it a second e-mail.
    for (const r of told) {
      const mail =
        kind === "owner"
          ? givenMail({
              wall: detail.wall,
              stepNo: step1Open ? 1 : null,
              stepName: step1Open ? (defs.find((d) => d.step_no === 1)?.name ?? null) : null,
              giver: senderName,
              owner: true,
              link,
              also,
            })
          : givenMail({
              wall: detail.wall,
              stepNo: def!.step_no,
              stepName: def!.name,
              giver: senderName,
              owner: r.id === detail.wall.owner_id && def!.step_no === 1,
              link,
            });
      try {
        await sendMail(settings, { to: [r.users!.email!], ...mail, replyTo });
      } catch (e) {
        refused = `The mail server refused it: ${quietReason(e)}`;
        break;
      }
      sent.push(r);
      if (kind === "given") await mark([r.id], def!.step_no);
      // The owner's e-mail said step 1 is with her: she is not told that again.
      if (kind === "owner" && step1Open) await mark([r.id], 1);
      // Nor that Dealer Approval is.
      if (kind === "owner" && also) await mark([r.id], approvalDef!.step_no);
    }
  }

  // The line in the history: for "turn" and "owner" it is also what stops a second e-mail.
  const sentIds = sent.map((r) => r.id);
  if (sentIds.length > 0) {
    const res = await admin.from("wall_events").insert({
      org_id: orgId,
      wall_id: wallId,
      step_no: kind === "owner" ? null : def!.step_no,
      kind:
        kind === "given"
          ? "step_given_mail"
          : kind === "turn"
            ? "step_turn_mail"
            : kind === "changes"
              ? "changes_mail"
              : "owner_mail",
      params: { to: sentIds },
      actor_id: me,
    });
    if (res.error) unrecorded = res.error.message;
  }

  const names = sent.map((r) => r.users?.full_name?.trim() || "Someone");
  if (refused) return json({ sent: names, error: refused }, 502);
  if (unrecorded) {
    return json(
      { sent: names, error: "The e-mail went, but it could not be written down that it did. Do not send it again; tell whoever keeps the app." },
      500,
    );
  }
  return json({ sent: names });
}
