// Display Walls — the three messages about a person's place in the module,
// in the app's own layout (mail/template.ts):
//
//   the INVITATION, with the link that lets them in;
//   the NOTE to somebody who already had a login and was added at once;
//   the SIGN-IN LINK for somebody who forgot their password.
//
// Each says who did it, what the person's place is, and has one button. A
// reply goes to the admin who pressed the button, not to the shared mailbox.

import { mailTemplate, type MailRow } from "@/lib/mail/template";
import { fullDate } from "./format";

type Mail = { subject: string; text: string; html: string };

const SIGNATURE = "Maximo Channel · Display Walls";

function place(a: { email?: string; teams: string[]; isAdmin: boolean }): MailRow[] {
  return [
    a.email ? { label: "You sign in as", value: a.email } : null,
    a.teams.length ? { label: "Teams", value: a.teams.join(", ") } : null,
    a.isAdmin ? { label: "Role", value: "Admin of Display Walls" } : null,
  ].filter((r): r is MailRow => r !== null);
}

export function invitationMail(a: {
  sender: string;
  email: string;
  teams: string[];
  isAdmin: boolean;
  link: string;
  expiresAt: string;
}): Mail {
  const until = fullDate(a.expiresAt);
  return {
    subject: `${a.sender} invited you to Display Walls`,
    ...mailTemplate({
      preheader: `Accept by ${until}`,
      eyebrow: "Invitation",
      title: "Display Walls",
      lead: `${a.sender} invited you to Display Walls on Maximo Channel, where Maximo Wood's display projects are run.`,
      sections: [{ heading: "Your place", rows: place(a) }],
      cta: { label: "Accept the invitation", href: a.link },
      footer: [
        SIGNATURE,
        `The link works once, until ${until}. Nothing happens until you press the button on the page it opens.`,
        `If you were not expecting this, ignore it. A reply goes to ${a.sender}.`,
      ],
    }),
  };
}

export function addedMail(a: { sender: string; teams: string[]; isAdmin: boolean; link: string }): Mail {
  const rows = place(a);
  return {
    subject: `${a.sender} added you to Display Walls`,
    ...mailTemplate({
      preheader: "It is in the top bar, beside the pages you already use.",
      eyebrow: "Display Walls",
      title: "You're in",
      lead: `${a.sender} added you to Display Walls on Maximo Channel. It is in the top bar, beside the pages you already use.`,
      sections: [
        rows.length
          ? { heading: "Your place", rows }
          : { heading: "Your place", lines: ["On no team yet: you read every project, comment and add documents."] },
      ],
      cta: { label: "Open Display Walls", href: a.link },
      footer: [SIGNATURE, `A reply goes to ${a.sender}.`],
    }),
  };
}

export function signInLinkMail(a: { sender: string; link: string; expiresAt: string }): Mail {
  const until = fullDate(a.expiresAt);
  return {
    subject: "Your sign-in link for Display Walls",
    ...mailTemplate({
      preheader: `Good until ${until}`,
      eyebrow: "Sign in",
      title: "Display Walls",
      lead: `${a.sender} sent you a link to sign in to Display Walls again. It lets you set a new password, or continue with Google.`,
      cta: { label: "Sign in", href: a.link },
      footer: [
        SIGNATURE,
        `The link works once, until ${until}. Nothing changes until you press the button on the page it opens.`,
        `If you did not ask for this, ignore it. A reply goes to ${a.sender}.`,
      ],
    }),
  };
}
