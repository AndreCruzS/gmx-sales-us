import type { SupabaseClient } from "@supabase/supabase-js";
import { mailSettings, sendMail } from "@/lib/mail/smtp";
import { guestAnswerMail, guestApprovedTurnMail, guestChangesMail } from "@/lib/walls/approval-mail";
import { answerRefusal } from "@/lib/walls/approval-page";
import { DEAD_LINK, json, readToken, serviceClient } from "@/lib/walls/link-server";
import { hashToken } from "@/lib/walls/link-token";

// A GUEST'S ANSWER, BY THEIR LINK. The database does the whole of it in one
// act (wall_approval_guest_answer): the link, the role, the round that waits,
// the steps that close and open. Then the people the answer concerns are told
// by e-mail, as they are when somebody of the team records it: whoever has
// Design & Rendering gets the words; the next step gets its turn; the
// project's owner gets the answer. An e-mail that does not go never undoes an
// answer: it is recorded, and the page says so.

type Answered = { round: number; wall_id: string; org_id: string; guest_id: string; guest_name: string };
type Member = { id: string; org_id: string; status: string; users: { email: string | null; full_name: string | null } | null };

async function addresses(admin: SupabaseClient, orgId: string, ids: string[]): Promise<Member[]> {
  if (ids.length === 0) return [];
  const { data } = await admin.from("memberships").select("id, org_id, status, users ( email, full_name )").in("id", ids);
  return ((data ?? []) as unknown as Member[]).filter((m) => m.org_id === orgId && m.status === "active" && !!m.users?.email);
}

async function tell(admin: SupabaseClient, origin: string, a: Answered, answer: "approved" | "changes", words: string | null) {
  const settings = mailSettings();
  if (!settings) return;
  const [wallRes, defsRes, stepsRes] = await Promise.all([
    admin.from("walls").select("code, owner_id, accounts ( name )").eq("id", a.wall_id).maybeSingle(),
    admin.from("wall_step_definitions").select("step_no, key, name").eq("org_id", a.org_id).order("step_no"),
    admin.from("wall_steps").select("step_no, status").eq("wall_id", a.wall_id).order("step_no"),
  ]);
  const w = wallRes.data as unknown as { code: string; owner_id: string | null; accounts: { name: string | null } | null } | null;
  if (!w) return;
  const defs = (defsRes.data ?? []) as { step_no: number; key: string; name: string }[];
  const steps = (stepsRes.data ?? []) as { step_no: number; status: string }[];
  const wall = { code: w.code, account_name: w.accounts?.name ?? null };
  const link = `${origin}/walls/${a.wall_id}`;
  const approvalNo = defs.find((d) => d.key === "approval")?.step_no ?? 0;
  // Changes open Design & Rendering again; an approval starts the first step after Dealer Approval that is in progress.
  const def =
    answer === "changes"
      ? defs.find((d) => d.key === "renderings")
      : defs.find((d) => d.step_no > approvalNo && steps.find((s) => s.step_no === d.step_no)?.status === "in_progress");

  const told = new Set<string>();
  if (def) {
    const aud = await admin.rpc("wall_step_audience", { p_wall_id: a.wall_id, p_step_no: def.step_no });
    const audience = (aud.data as { team: boolean; ids: string[] } | null) ?? { team: true, ids: [] };
    const people = await addresses(admin, a.org_id, audience.ids);
    if (people.length > 0) {
      const mail =
        answer === "changes"
          ? guestChangesMail({ wall, guest: a.guest_name, stepNo: def.step_no, stepName: def.name, round: a.round, words: words ?? "", toTeam: audience.team, link })
          : guestApprovedTurnMail({ wall, guest: a.guest_name, stepNo: def.step_no, stepName: def.name, round: a.round, toTeam: audience.team, link });
      try {
        await sendMail(settings, { to: people.map((p) => p.users!.email!), ...mail });
        for (const p of people) told.add(p.id);
        await admin.from("wall_events").insert({
          org_id: a.org_id,
          wall_id: a.wall_id,
          step_no: def.step_no,
          kind: answer === "changes" ? "changes_mail" : "step_turn_mail",
          params: { to: people.map((p) => p.id) },
          actor_id: null,
        });
      } catch {
        // Said by the history's silence: no line that somebody was told.
      }
    }
  }
  // The owner hears the answer at once, unless the e-mail above already told her.
  if (w.owner_id && !told.has(w.owner_id)) {
    const [owner] = await addresses(admin, a.org_id, [w.owner_id]);
    if (owner) {
      try {
        await sendMail(settings, {
          to: [owner.users!.email!],
          ...guestAnswerMail({ wall, guest: a.guest_name, answer, round: a.round, words, link }),
        });
        await admin.from("wall_events").insert({
          org_id: a.org_id,
          wall_id: a.wall_id,
          step_no: approvalNo || null,
          kind: "guest_answer_mail",
          params: { to: [owner.id] },
          actor_id: null,
        });
      } catch {
        // As above.
      }
    }
  }
}

export async function POST(req: Request) {
  const input = await readToken(req);
  if (!input) return json({ ok: false, error: DEAD_LINK }, 404);
  const answer = input.body.answer;
  const words = typeof input.body.words === "string" ? input.body.words.trim() : "";
  if (answer !== "approved" && answer !== "changes") return json({ ok: false, error: "Approve, or request changes." }, 400);
  if (answer === "changes" && !words) return json({ ok: false, error: "Say what should change." }, 400);
  // What was said of each rendering; the database checks every entry against the round.
  const decisions = Array.isArray(input.body.decisions) ? input.body.decisions.slice(0, 500) : null;
  if (words.length > 4000) return json({ ok: false, error: "That is too long: four thousand characters at most." }, 400);

  const admin = serviceClient();
  if (!admin) return json({ ok: false, error: "The page is not set up yet." }, 503);
  const { data, error } = await admin.rpc("wall_approval_guest_answer", {
    p_token_hash: hashToken(input.token),
    p_answer: answer,
    // An approval may carry comments too: they are kept with the round.
    p_words: words || null,
    p_decisions: decisions,
  });
  if (error) {
    if (error.code === "42501") {
      return json({ ok: false, error: /to see/.test(error.message) ? error.message : DEAD_LINK }, 403);
    }
    if (error.code === "23514") return json({ ok: false, error: answerRefusal(error.message) }, 409);
    return json({ ok: false, error: "That did not go through. Try again." }, 500);
  }
  await tell(admin, new URL(req.url).origin, data as Answered, answer, words || null).catch(() => undefined);
  return json({ ok: true });
}
