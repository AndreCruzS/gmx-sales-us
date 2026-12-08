import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { mailSettings, sendMail } from "@/lib/mail/smtp";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  MAIL_CARRY_BYTES,
  pickAttachments,
  shippingAlertMail,
  shippingAlertRecipients,
  shippingAlertState,
  stepDocumentNames,
} from "@/lib/walls/alerts";
import { type MailAttachment } from "@/lib/mail/smtp";
import { quietReason } from "@/lib/walls/step-mail";
import type { WallDetail, WallEvent, WallStepDef } from "@/lib/walls/types";

// THE SHIPPING ALERT (Gabi, 3 Dec). When the shipping step of a wall is
// completed, the project owner and whoever is with Installation are told by
// e-mail, from the shared mailbox. (The sales rep was told too until 8 Dec: a
// display wall is not the rep's, said the team that runs the module.)
//
// Everything the caller is allowed to know is read AS THE CALLER (the wall, its
// steps, its history: a module member of the organisation, or nothing). Two
// things need the server's own key and happen only after those checks: reading
// the recipients' addresses (no address ever reaches a browser in this module)
// and writing the "alert sent" line (clients cannot write the history).
//
// It never sends twice for the same completion, and it says plainly why it did
// not send: nothing owed, nobody to tell, mail not set up, or Google's refusal.

const no = (status: number, error: string) =>
  NextResponse.json({ sent: false, error }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { wallId?: unknown } | null;
  const wallId = typeof body?.wallId === "string" ? body.wallId : "";
  if (!/^[0-9a-f-]{36}$/i.test(wallId)) return no(400, "Which wall?");

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return no(401, "Sign in first");

  // As the caller.
  const [detailRes, meRes, defsRes, eventsRes] = await Promise.all([
    supabase.rpc("wall_detail", { p_wall_id: wallId }),
    supabase.rpc("wall_me"),
    supabase.from("wall_step_definitions").select("step_no, key, name, team_id, sla_days").order("step_no"),
    supabase
      .from("wall_events")
      .select("id, wall_id, step_no, kind, params, actor_id, created_at, seq")
      .eq("wall_id", wallId)
      .order("seq", { ascending: false })
      .limit(1000),
  ]);
  const detail = detailRes.data as WallDetail | null;
  if (detailRes.error || !detail) return no(404, "That wall is not one you can see");
  const me = meRes.data as { admin: boolean; membership_id: string | null; team_ids: string[] } | null;
  const defs = (defsRes.data ?? []) as WallStepDef[];
  const events = (eventsRes.data ?? []) as WallEvent[];

  const shipping = defs.find((d) => d.key === "shipping");
  if (!shipping || !me?.membership_id) return no(403, "This is not yours to send");
  // Who completes the step sends its alert: an admin, the step's team, or
  // whoever is with the step on this project.
  const withIt = detail.steps.find((s) => s.step_no === shipping.step_no)?.people.some((p) => p.id === me.membership_id);
  if (!(me.admin || (me.team_ids ?? []).includes(shipping.team_id) || withIt)) {
    return no(403, "Only the people the step is with or a Display Walls admin send this alert");
  }

  const state = shippingAlertState(events, defs);
  if (!state.due) {
    return NextResponse.json(
      { sent: false, already: state.sent !== null, error: state.sent ? null : `${shipping.name} is not completed yet` },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const ids = shippingAlertRecipients(detail.wall, detail.steps, defs);
  if (ids.length === 0) {
    return no(422, "Nobody to tell yet: say who the project owner is, or who Installation is with");
  }

  const settings = mailSettings();
  if (!settings) return no(503, "Mail is not set up yet");

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !url) return no(503, "Mail is not set up yet");
  const admin = createClient(url, key, { auth: { persistSession: false } });

  const [wallRow, memberRows] = await Promise.all([
    admin.from("walls").select("org_id").eq("id", wallId).maybeSingle(),
    admin
      .from("memberships")
      .select("id, org_id, status, users ( email, full_name )")
      .in("id", [...ids, me.membership_id]),
  ]);
  const orgId = (wallRow.data as { org_id: string } | null)?.org_id;
  if (!orgId) return no(404, "That wall is not one you can see");
  type Row = { id: string; org_id: string; status: string; users: { email: string | null; full_name: string | null } | null };
  const rows = ((memberRows.data ?? []) as unknown as Row[]).filter((r) => r.org_id === orgId);
  const person = (id: string | null) => rows.find((r) => r.id === id) ?? null;
  const told = ids
    .map(person)
    .filter((r): r is Row => !!r && r.status === "active" && !!r.users?.email);
  if (told.length === 0) return no(422, "None of the people to tell has an e-mail address on file");

  const sender = person(me.membership_id);
  const install = defs.find((d) => d.key === "installation");
  const installers = detail.steps.find((s) => s.step_no === install?.step_no)?.people.map((p) => p.id) ?? [];
  const installerName = installers
    .map((id) => person(id)?.users?.full_name?.trim())
    .filter((n): n is string => !!n)
    .join(" and ");
  // WHAT THE MESSAGE CARRIES (Gabriela, 8 Dec: the pallet's photos and the BOL
  // go with it, as in the e-mail she writes by hand). The newest version of
  // each document of the step: a photo in its light copy, shown inside the
  // page; anything else as a file to open. Read with the server's own key —
  // the caller's right to the project was settled above. What does not fit
  // under the size a mailbox takes is left out, largest first, and named.
  const newest = new Map<string, (typeof detail.files)[number]>();
  for (const f of detail.files ?? []) {
    if (f.kind !== "shipping") continue;
    const have = newest.get(f.doc_id);
    if (!have || f.version_no > have.version_no) newest.set(f.doc_id, f);
  }
  const carried: { name: string; bytes: number; file: MailAttachment; photo: boolean }[] = [];
  // Named in the message as not carried: past the twelfth, plainly too large
  // to be worth reading into memory, or not readable just now.
  const skipped: string[] = [];
  const ordered = [...newest.values()].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  for (const [i, f] of ordered.entries()) {
    const photo = f.mime_type.startsWith("image/") && !!f.view_path;
    // A photo travels as its light copy; anything else as it was uploaded, and
    // its size is known before it is read.
    if (i >= 12 || (!photo && f.size_bytes > MAIL_CARRY_BYTES)) {
      skipped.push(f.file_name);
      continue;
    }
    const got = await admin.storage.from("walls").download(photo ? f.view_path! : f.storage_path);
    if (got.error || !got.data) {
      skipped.push(f.file_name);
      continue;
    }
    const content = Buffer.from(await got.data.arrayBuffer());
    carried.push({
      name: f.file_name,
      bytes: content.byteLength,
      photo,
      file: {
        filename: photo ? f.file_name.replace(/\.[^.]+$/, "") + ".jpg" : f.file_name,
        content,
        contentType: photo ? "image/jpeg" : f.mime_type,
      },
    });
  }
  const pick = pickAttachments(carried);
  const kept = pick.keep.map((i) => carried[i]);
  const photos = kept.filter((c) => c.photo).map((c, i) => ({ cid: `photo-${i + 1}@display-walls`, alt: c.name, c }));
  const attachments: MailAttachment[] = [
    ...photos.map((p) => ({ ...p.c.file, cid: p.cid })),
    ...kept.filter((c) => !c.photo).map((c) => c.file),
  ];

  const mail = shippingAlertMail({
    wall: detail.wall,
    stepName: shipping.name,
    senderName: sender?.users?.full_name?.trim() || "Someone",
    documents: stepDocumentNames(detail.files ?? [], "shipping"),
    next: install ? `${install.name}${installerName ? `, with ${installerName}` : ""}` : null,
    link: `${new URL(req.url).origin}/walls/${wallId}`,
    delivery: detail.delivery ?? null,
    photos: photos.map((p) => ({ cid: p.cid, alt: p.alt })),
    left: [...pick.left, ...skipped],
  });

  try {
    await sendMail(settings, {
      to: told.map((r) => r.users!.email!),
      ...mail,
      replyTo: sender?.users?.email ?? undefined,
      attachments,
    });
  } catch (e) {
    return no(502, `The mail server refused it: ${quietReason(e)}`);
  }

  const sentTo = told.map((r) => r.id);
  await admin.from("wall_events").insert({
    org_id: orgId,
    wall_id: wallId,
    step_no: shipping.step_no,
    kind: "shipping_alert",
    params: { to: sentTo },
    actor_id: me.membership_id,
  });
  return NextResponse.json({ sent: true, to: sentTo }, { headers: { "Cache-Control": "no-store" } });
}
