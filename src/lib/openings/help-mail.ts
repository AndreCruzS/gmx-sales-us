// The two e-mails of a help request: to whoever answers them, and the answer
// back to the rep. What each says; the sending is the route's.

import { mailTemplate, type MailRow } from "@/lib/mail/template";
import { displayAccountName } from "@/lib/format";
import { firstName, reasonLabel } from "./help";

/** What public.opening_help_mail returns. */
export interface HelpMailFacts {
  id: string;
  account_id: string;
  dealer: string;
  city: string | null;
  state: string | null;
  step: string;
  reason: string;
  note: string | null;
  asked_by: string;
  asked_by_name: string | null;
  /** The rep who has the cards now: support may have asked, or the dealer moved. */
  rep: string | null;
  answer: string | null;
  closed_by: string | null;
  closed_by_name: string | null;
  closed_how: "ANSWERED" | "WITHDRAWN" | "DONE" | null;
  asked_mail_at: string | null;
  answer_mail_at: string | null;
  /** Memberships told when help is asked for. */
  team: string[];
}

export type HelpMailKind = "asked" | "answered";

/** Who this e-mail is owed to now; empty when it already went or is not due. */
export function helpMailOwed(kind: HelpMailKind, f: HelpMailFacts): string[] {
  if (kind === "asked") {
    return f.closed_how === null && f.asked_mail_at === null ? f.team.filter((id) => id !== f.asked_by) : [];
  }
  if (f.closed_how !== "ANSWERED" || f.answer_mail_at !== null) return [];
  // Whoever has the work reads the answer, and whoever asked.
  return [...new Set([f.rep, f.asked_by])].filter((id): id is string => id !== null && id !== f.closed_by);
}

/** The one person whose act owes the e-mail: only they may ask for it. */
export function helpMailActor(kind: HelpMailKind, f: HelpMailFacts): string | null {
  return kind === "asked" ? f.asked_by : f.closed_by;
}

export function helpMail(kind: HelpMailKind, f: HelpMailFacts, origin: string) {
  const dealer = displayAccountName(f.dealer);
  const where = [f.city, f.state].filter(Boolean).join(", ");
  const rep = f.asked_by_name?.trim() || "A rep";
  const rows: MailRow[] = [
    { label: "Dealer", value: where ? `${dealer} · ${where}` : dealer },
    { label: "Step", value: f.step },
    { label: "Reason", value: reasonLabel(f.reason) },
  ];
  if (kind === "asked") {
    const subject = `${firstName(rep)} needs help: ${dealer}`;
    return {
      subject,
      ...mailTemplate({
        preheader: `${reasonLabel(f.reason)}${f.note ? ` · ${f.note}` : ""}`,
        eyebrow: "Help asked",
        title: dealer,
        lead: `${rep} is stuck on a step and needs a hand.`,
        textLead: `${rep} is stuck on a step at ${dealer} and needs a hand.`,
        sections: [
          { heading: "Where it stopped", rows },
          ...(f.note ? [{ heading: `In ${firstName(rep)}'s words`, lines: [f.note] }] : []),
        ],
        cta: { label: "Take it or answer", href: `${origin}/reps` },
        footer: ["Maximo Channel", "Answer in the app, so it shows on the step and the rep can go on."],
      }),
    };
  }
  const who = f.closed_by_name?.trim() || "The office";
  return {
    subject: `${firstName(who)} answered: ${dealer}`,
    ...mailTemplate({
      preheader: f.answer ?? "",
      eyebrow: "Help answered",
      title: dealer,
      lead: `${who} answered the help asked for. The step has a new business day from now.`,
      textLead: `${who} answered the help asked for at ${dealer}. The step has a new business day from now.`,
      sections: [
        { heading: "The answer", lines: [f.answer ?? ""] },
        { heading: "What was asked", rows },
      ],
      cta: { label: "Open my dealers", href: `${origin}/` },
      footer: ["Maximo Channel", "Still stuck? Ask again on the same step."],
    }),
  };
}
