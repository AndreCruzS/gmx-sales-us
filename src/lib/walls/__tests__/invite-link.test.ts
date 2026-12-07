import { describe, expect, it } from "vitest";
import { invitationStateLine, inviteOutcomeLine, maskEmail, passwordProblem } from "../invite-link";
import { hashToken, newToken } from "../link-token";
import { addedMail, invitationMail, signInLinkMail } from "../people-mail";
import { INVITE_TOKEN } from "@/lib/supabase/gate";

const now = new Date("2026-12-10T12:00:00Z");

describe("a link's token", () => {
  it("is 32 random bytes as they go in a path, and never the same twice", () => {
    const a = newToken();
    const b = newToken();
    expect(a).toMatch(INVITE_TOKEN);
    expect(b).toMatch(INVITE_TOKEN);
    expect(a).not.toBe(b);
  });

  it("is kept as its sha-256, which says nothing of it", () => {
    expect(hashToken("token one")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken("token one")).toBe(hashToken("token one"));
    expect(hashToken("token one")).not.toBe(hashToken("token two"));
    // The digest of the empty string is a published value: the function is sha-256, not something like it.
    expect(hashToken("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
});

describe("a password the invited person sets", () => {
  it("is at least ten characters", () => {
    expect(passwordProblem("")).toBe("Choose a password of at least 10 characters");
    expect(passwordProblem("short")).toBe("Choose a password of at least 10 characters");
    expect(passwordProblem("ten chars!")).toBeNull();
  });

  it("is not longer than the sign-in service keeps", () => {
    expect(passwordProblem("x".repeat(72))).toBeNull();
    expect(passwordProblem("x".repeat(73))).toBe("A password is 72 characters at most");
  });
});

describe("an address shown to somebody it may not belong to", () => {
  it("keeps its first letter and its domain", () => {
    expect(maskEmail("kelly@example.com")).toBe("k…@example.com");
    expect(maskEmail("a@b.co")).toBe("a…@b.co");
    expect(maskEmail("not an address")).toBe("…");
  });
});

describe("where an invitation stands, for the admin", () => {
  const inv = { emailed_at: null as string | null, email_error: null as string | null, link_expires_at: null as string | null };

  it("says it was e-mailed and until when the link is good", () => {
    expect(
      invitationStateLine({ ...inv, emailed_at: "2026-12-07T15:00:00Z", link_expires_at: "2026-12-14T15:00:00Z" }, now),
    ).toBe("e-mailed 7 Dec · link good until 14 Dec");
  });

  it("says when the link has run out", () => {
    expect(
      invitationStateLine({ ...inv, emailed_at: "2026-12-01T15:00:00Z", link_expires_at: "2026-12-08T15:00:00Z" }, now),
    ).toBe("e-mailed 1 Dec · link expired 8 Dec");
  });

  it("says why the e-mail did not go, before anything else", () => {
    expect(
      invitationStateLine(
        { emailed_at: "2026-12-01T15:00:00Z", email_error: "Mailbox unavailable", link_expires_at: "2026-12-14T15:00:00Z" },
        now,
      ),
    ).toBe("the e-mail did not go: Mailbox unavailable");
  });

  it("says so when nothing was e-mailed", () => {
    expect(invitationStateLine(inv, now)).toBe("not e-mailed");
  });
});

describe("what the admin is told after inviting", () => {
  it("says the invitation was e-mailed", () => {
    expect(inviteOutcomeLine({ status: "invited", email: "kelly@example.com", mailed: true, mailError: null })).toBe(
      "The invitation was e-mailed to kelly@example.com. Its link is good for 7 days.",
    );
  });

  it("says the person was added and told", () => {
    expect(inviteOutcomeLine({ status: "added", email: "tj@gmxgroup.com", mailed: true, mailError: null })).toBe(
      "tj@gmxgroup.com is in Display Walls now, and was told by e-mail.",
    );
  });

  it("says plainly when the e-mail did not go, and that nothing was lost", () => {
    expect(
      inviteOutcomeLine({ status: "invited", email: "kelly@example.com", mailed: false, mailError: "Mailbox unavailable" }),
    ).toBe("kelly@example.com is invited, but the e-mail did not go: Mailbox unavailable. Send it again from the list below.");
    expect(inviteOutcomeLine({ status: "added", email: "tj@gmxgroup.com", mailed: false, mailError: "Mail is not set up yet" })).toBe(
      "tj@gmxgroup.com is in Display Walls now. The e-mail telling them did not go: Mail is not set up yet.",
    );
  });
});

describe("the e-mails", () => {
  const link = "https://sales.example.com/invite/Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmF";
  const expiresAt = "2026-12-14T15:00:00Z";

  it("the invitation says who invited, the person's place, one button and how long it is good", () => {
    const m = invitationMail({
      sender: "Gabriela Sousa",
      email: "kelly@example.com",
      teams: ["Design / Rendering", "Marketing"],
      isAdmin: true,
      link,
      expiresAt,
    });
    expect(m.subject).toBe("Gabriela Sousa invited you to Display Walls");
    expect(m.text).toBe(
      [
        "Gabriela Sousa invited you to Display Walls on Maximo Channel, where Maximo Wood's display projects are run.",
        "",
        "Your place",
        "You sign in as: kelly@example.com",
        "Teams: Design / Rendering, Marketing",
        "Role: Admin of Display Walls",
        "",
        `Accept the invitation: ${link}`,
        "",
        "Maximo Channel · Display Walls",
        "The link works once, until 14 Dec 2026. Nothing happens until you press the button on the page it opens.",
        "If you were not expecting this, ignore it. A reply goes to Gabriela Sousa.",
      ].join("\n"),
    );
    expect(m.html).toContain(`href="${link}"`);
    expect(m.html).toContain("Accept by 14 Dec 2026");
    expect(m.html).toContain("cid:maximo-badge");
  });

  it("leaves out the teams and the role somebody does not have", () => {
    const m = invitationMail({ sender: "Gabriela Sousa", email: "k@example.com", teams: [], isAdmin: false, link, expiresAt });
    expect(m.text).toContain("Your place\nYou sign in as: k@example.com\n\nAccept the invitation");
  });

  it("the note to somebody added at once has no link to take up, only the way in", () => {
    const m = addedMail({ sender: "Gabriela Sousa", teams: ["Sales"], isAdmin: false, link: "https://sales.example.com/walls" });
    expect(m.subject).toBe("Gabriela Sousa added you to Display Walls");
    expect(m.text).toBe(
      [
        "Gabriela Sousa added you to Display Walls on Maximo Channel. It is in the top bar, beside the pages you already use.",
        "",
        "Your place",
        "Teams: Sales",
        "",
        "Open Display Walls: https://sales.example.com/walls",
        "",
        "Maximo Channel · Display Walls",
        "A reply goes to Gabriela Sousa.",
      ].join("\n"),
    );
    expect(addedMail({ sender: "G", teams: [], isAdmin: false, link: "x" }).text).toContain(
      "Your place\n- On no team yet: you read every project, comment and add documents.",
    );
  });

  it("the sign-in link says what it is and how long it is good", () => {
    const m = signInLinkMail({ sender: "Gabriela Sousa", link, expiresAt });
    expect(m.subject).toBe("Your sign-in link for Display Walls");
    expect(m.text).toBe(
      [
        "Gabriela Sousa sent you a link to sign in to Display Walls again. It lets you set a new password, or continue with Google.",
        "",
        `Sign in: ${link}`,
        "",
        "Maximo Channel · Display Walls",
        "The link works once, until 14 Dec 2026. Nothing changes until you press the button on the page it opens.",
        "If you did not ask for this, ignore it. A reply goes to Gabriela Sousa.",
      ].join("\n"),
    );
  });
});
