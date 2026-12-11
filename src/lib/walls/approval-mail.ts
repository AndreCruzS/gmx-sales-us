// Display Walls — the approval page's e-mails, in the app's own layout:
//
//   the INVITATION to somebody outside, with their personal link;
//   the ANSWER a guest gave, to the project's owner;
//   the guest's REQUEST FOR CHANGES, to whoever has Design & Rendering.
//
// What each says; sending and who is told are the routes' (api/walls/approval).

import { mailTemplate, type MailRow } from "@/lib/mail/template";
import type { GuestRole } from "./approval-page";

type Mail = { subject: string; text: string; html: string };
type Project = { code: string; account_name: string | null };

const SIGNATURE = "Maximo Channel · Display Walls";
const what = (w: Project) => (w.account_name ? `${w.account_name} (${w.code})` : w.code);
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function guestInviteMail(a: {
  sender: string;
  role: GuestRole;
  wall: Project;
  /** The round that waits, when one does. */
  round: { round_no: number; files: number; drawings: number } | null;
  link: string;
}): Mail {
  const to = a.role === "approver" ? "to approve" : "to see";
  const lead = `${a.sender} sent you the renderings of ${what(a.wall)} ${to}.`;
  const rows: MailRow[] = a.round
    ? [
        { label: "Round", value: String(a.round.round_no), data: true },
        { label: "Renderings", value: count(a.round.files, "file"), data: true },
        ...(a.round.drawings ? [{ label: "Technical drawings", value: count(a.round.drawings, "file"), data: true }] : []),
      ]
    : [];
  return {
    subject: a.role === "approver" ? `Renderings for your approval: ${what(a.wall)}` : `Renderings to see: ${what(a.wall)}`,
    ...mailTemplate({
      preheader: lead,
      eyebrow: `Display wall · ${a.wall.code}`,
      title: a.wall.account_name ?? a.wall.code,
      lead,
      sections: rows.length ? [{ heading: "What was sent", rows }] : [],
      cta: { label: a.role === "approver" ? "Open and answer" : "Open the renderings", href: a.link },
      footer: [
        SIGNATURE,
        a.role === "approver"
          ? "The link is yours: on the page you approve, or say what should change. No account is needed."
          : "The link is yours: it shows the renderings and what was answered. No account is needed.",
        `If you were not expecting this, ignore it. A reply goes to ${a.sender}.`,
      ],
    }),
  };
}

export function guestAnswerMail(a: {
  wall: Project;
  guest: string;
  answer: "approved" | "changes";
  round: number;
  words: string | null;
  link: string;
}): Mail {
  const said = a.answer === "approved" ? "approved" : "asked for changes on";
  const lead = `${a.guest} (invited) ${said} round ${a.round} on the approval page.`;
  return {
    subject: `${a.answer === "approved" ? "Approved" : "Changes requested"}: ${what(a.wall)}`,
    ...mailTemplate({
      preheader: lead,
      eyebrow: `${a.answer === "approved" ? "Approved" : "Changes requested"} · ${a.wall.code}`,
      title: a.wall.account_name ?? a.wall.code,
      lead,
      sections: a.words ? [{ heading: "What was asked", rows: [{ label: `In ${a.guest}'s words`, value: a.words }] }] : [],
      cta: { label: "Open the project", href: a.link },
      footer: [SIGNATURE, "You get this because the project is yours."],
    }),
  };
}

export function guestChangesMail(a: {
  wall: Project;
  guest: string;
  stepNo: number;
  stepName: string;
  round: number;
  words: string;
  toTeam: boolean;
  link: string;
}): Mail {
  const step = `${a.stepNo} · ${a.stepName}`;
  const lead = `${a.guest} (invited) answered round ${a.round} on the approval page: changes requested. ${step} is open again${
    a.toTeam ? ". Nobody is on it yet: it is your team's." : " and is with you."
  }`;
  return {
    subject: `Changes requested: ${what(a.wall)}`,
    ...mailTemplate({
      preheader: lead,
      eyebrow: `Changes requested · ${a.wall.code}`,
      title: a.wall.account_name ?? a.wall.code,
      lead,
      sections: [{ heading: "What was asked", rows: [{ label: `In ${a.guest}'s words`, value: a.words }] }],
      cta: { label: "Open the project", href: a.link },
      footer: [SIGNATURE, `You get this because the step is ${a.toTeam ? "your team's" : "with you"}.`],
    }),
  };
}

export function guestApprovedTurnMail(a: {
  wall: Project;
  guest: string;
  stepNo: number;
  stepName: string;
  round: number;
  toTeam: boolean;
  link: string;
}): Mail {
  const step = `${a.stepNo} · ${a.stepName}`;
  const lead = `${a.guest} (invited) approved round ${a.round} on the approval page. ${step} has started${
    a.toTeam ? ". Nobody is on it yet: it is your team's." : " and is with you."
  }`;
  return {
    subject: `Your turn: ${step}, ${what(a.wall)}`,
    ...mailTemplate({
      preheader: lead,
      eyebrow: `Your turn · ${a.wall.code}`,
      title: a.wall.account_name ?? a.wall.code,
      lead,
      cta: { label: "Open the project", href: a.link },
      footer: [SIGNATURE, `You get this because the step is ${a.toTeam ? "your team's" : "with you"}.`],
    }),
  };
}
