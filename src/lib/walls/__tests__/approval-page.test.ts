import { describe, expect, it } from "vitest";
import { answeredBy, withGuestNames } from "../approval";
import { guestAnswerMail, guestChangesMail, guestInviteMail } from "../approval-mail";
import {
  answerRefusal,
  answeredLine,
  canAnswer,
  composeWords,
  reviewAnswer,
  reviewDecisions,
  reviewLeft,
  reviewSentence,
  reviewState,
  guestStateLine,
  inviteOutcome,
  inviteSentence,
  pageCurrent,
  pageEarlier,
  pageStanding,
  roundHolds,
  type ApprovalGuest,
  type ApprovalPageData,
  type PageFile,
  type PageRound,
} from "../approval-page";
import { renderWallEvent as eventLine } from "../events";
import type { WallRound } from "../types";

const now = new Date("2026-12-12T15:00:00Z");
const file = (name: string): PageFile => ({
  id: name, name, path: null, version: 1, kind: "image", size: 10, thumb: "t", view: "v", open: "o", download: "d", gone: false,
});
const round = (no: number, patch: Partial<PageRound> = {}): PageRound => ({
  round_no: no, sent_at: "2026-12-11T15:00:00Z", sent_name: "Gabriela Sousa", files: [file("a.png"), file("b.png")],
  brought_over: false, answer: null, answered_at: null, answered_name: null,
  answered_by_guest: false, words: null, decisions: [], ...patch,
});
const page = (rounds: PageRound[], patch: Partial<ApprovalPageData> = {}): ApprovalPageData => ({
  wall: { id: "w", code: "DW-031", account_name: "Northgate", store_city: "Riverside", store_state: "CA", closed: false },
  open: true, guest: { name: "Dana Whitfield", role: "approver" }, can_record: false, approval_step: null, rounds, ...patch,
});

describe("the approval page", () => {
  it("leads with the round that waits, and puts the answered ones under it, newest first", () => {
    const p = page([
      round(1, { answer: "changes", answered_at: "2026-12-04T10:00:00Z", answered_name: "Dana Whitfield", answered_by_guest: true, words: "Darker" }),
      round(2, { answer: "replaced", answered_at: "2026-12-05T10:00:00Z" }),
      round(3),
    ]);
    expect(pageCurrent(p)?.round_no).toBe(3);
    expect(pageEarlier(p).map((r) => r.round_no)).toEqual([1]);
  });

  it("gives the buttons only to an invited approver while the answer is open", () => {
    expect(canAnswer(page([round(1)]))).toBe(true);
    expect(canAnswer(page([round(1)], { guest: { name: "Marcus", role: "viewer" } }))).toBe(false);
    expect(canAnswer(page([round(1)], { guest: null }))).toBe(false);
    // Somebody of the team who has Dealer Approval records the dealer's answer on the page.
    expect(canAnswer(page([round(1)], { guest: null, can_record: true }))).toBe(true);
    expect(canAnswer(page([round(1)], { guest: null, can_record: true, open: false }))).toBe(false);
    expect(canAnswer(page([round(1)], { open: false }))).toBe(false);
    expect(canAnswer(page([round(1, { answer: "approved", answered_at: "2026-12-12T10:00:00Z" })]))).toBe(false);
  });

  it("says where the round stands, to whoever reads", () => {
    expect(pageStanding(page([round(2)]), now)).toEqual({
      tone: "wait",
      title: "Round 2 is waiting for your answer",
      sub: "Sent 11 Dec by Gabriela Sousa · 2 renderings",
    });
    expect(pageStanding(page([round(2)], { guest: null }), now).title).toBe("Round 2 is waiting for the dealer's answer");
    expect(pageStanding(page([round(2)], { open: false }), now).sub).toMatch(/The answer is not open yet\.$/);
    const approved = round(2, { answer: "approved", answered_at: "2026-12-12T10:00:00Z", answered_name: "Dana Whitfield", answered_by_guest: true });
    expect(pageStanding(page([approved]), now)).toEqual({
      tone: "done", title: "Round 2 was approved", sub: "Approved 12 Dec by Dana Whitfield (invited)",
    });
    expect(pageStanding(page([]), now).title).toBe("Nothing was sent for approval yet");
  });

  it("tells a guest's answer from the team's", () => {
    const base = { answer: "changes" as const, answered_at: "2026-12-12T10:00:00Z", answered_name: "Deon Carter" };
    expect(answeredLine(round(1, base), now)).toBe("Changes requested 12 Dec by Deon Carter");
    expect(answeredLine(round(1, { ...base, answered_by_guest: true }), now)).toBe("Changes requested 12 Dec by Deon Carter (invited)");
    expect(roundHolds({ files: [] })).toBe("no rendering on record");
  });

  it("puts a refusal in words for the person on the page", () => {
    expect(answerRefusal("Only a step in progress takes the dealer's answer")).toMatch(/already answered/);
    expect(answerRefusal("Say what the dealer asked to change")).toBe("Say what the dealer asked to change");
  });
});

describe("rendering by rendering", () => {
  const files = [{ id: "a", name: "Front wall.png" }, { id: "b", name: "Counter.png" }, { id: "c", name: "Left.png" }];

  it("counts what was looked at and says which is next", () => {
    expect(reviewState(files, {})).toEqual({ total: 3, reviewed: 0, changes: 0, next: 0, done: false });
    expect(reviewState(files, { a: "approved", c: "changes" })).toEqual({ total: 3, reviewed: 2, changes: 1, next: 1, done: false });
    expect(reviewState([], {}).done).toBe(false);
  });

  it("has no answer before the last rendering, then approves only when every one is approved", () => {
    expect(reviewAnswer(files, { a: "approved", b: "approved" })).toBeNull();
    expect(reviewAnswer(files, { a: "approved", b: "approved", c: "approved" })).toBe("approved");
    expect(reviewAnswer(files, { a: "approved", b: "changes", c: "approved" })).toBe("changes");
  });

  it("says before sending what the answer will be", () => {
    expect(reviewSentence(files, { a: "approved" })).toBe(
      "1 of 3 reviewed. Your answer can be sent once every rendering is approved or has a change asked.",
    );
    expect(reviewSentence(files, { a: "approved", b: "approved", c: "approved" })).toBe("3 of 3 reviewed: all approved. Sending approves the round.");
    expect(reviewSentence(files, { a: "approved", b: "changes", c: "changes" })).toBe(
      "3 of 3 reviewed: 2 to change. Sending asks the design team for those changes.",
    );
  });

  it("says how many are still to look at, on the button that leads to them", () => {
    expect(reviewLeft(files, {})).toBe("Review the 3 renderings");
    expect(reviewLeft(files, { a: "approved" })).toBe("Review the 2 left");
    expect(reviewLeft(files, { a: "approved", b: "changes" })).toBe("Review the last one");
    expect(reviewLeft(files.slice(0, 1), {})).toBe("Review the rendering");
  });

  it("puts the words together: what to change first, then comments on approved ones, then the general words", () => {
    const marks = { a: "approved", b: "changes", c: "approved" } as const;
    const notes = { a: " Love it ", b: "Face the entrance", c: "  " };
    expect(composeWords(files, marks, notes, "  And a bigger logo. ")).toBe(
      "Counter.png: Face the entrance\nFront wall.png (approved): Love it\nAnd a bigger logo.",
    );
    expect(composeWords(files, { a: "approved" }, {}, " ")).toBe("");
    expect(reviewDecisions(files, marks, notes)).toEqual([
      { file_id: "a", decision: "approved", note: "Love it" },
      { file_id: "b", decision: "changes", note: "Face the entrance" },
      { file_id: "c", decision: "approved", note: null },
    ]);
  });
});

describe("who is invited", () => {
  const guest = (patch: Partial<ApprovalGuest> = {}): ApprovalGuest => ({
    id: "g", name: "Dana Whitfield", email: "dana@northgate.example", role: "approver", invited_at: "2026-12-11T15:00:00Z",
    emailed_at: null, email_error: null, last_seen_at: null, removed_at: null, has_link: false, ...patch,
  });

  it("says where each person stands", () => {
    expect(guestStateLine(guest(), now)).toBe("not e-mailed yet");
    expect(guestStateLine(guest({ has_link: true, emailed_at: "2026-12-11T15:00:00Z" }), now)).toBe("link e-mailed 11 Dec · not opened yet");
    expect(guestStateLine(guest({ has_link: true, emailed_at: "2026-12-11T15:00:00Z", last_seen_at: "2026-12-12T09:00:00Z" }), now)).toBe(
      "link e-mailed 11 Dec · opened 12 Dec",
    );
    expect(guestStateLine(guest({ email_error: "Mail is not set up yet" }), now)).toBe("the e-mail did not go: Mail is not set up yet");
    expect(guestStateLine(guest({ removed_at: "2026-12-12T09:00:00Z" }), now)).toBe("removed 12 Dec");
  });

  it("says before the click who gets a link, and after it what went", () => {
    expect(inviteSentence([])).toBe("Nobody outside is e-mailed: nobody is invited to the approval page yet.");
    expect(inviteSentence([], 2)).toBe("Nobody outside is e-mailed: no invited person is ticked.");
    expect(inviteSentence(["Dana"])).toBe("Dana gets the link to the approval page by e-mail.");
    expect(inviteSentence(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more get the link to the approval page by e-mail.");
    expect(inviteOutcome([])).toBeNull();
    expect(
      inviteOutcome([
        { id: "1", name: "Dana", mailed: true, error: null },
        { id: "2", name: "Marcus", mailed: false, error: "The mail server refused it" },
      ]),
    ).toBe("The link was e-mailed to Dana. Marcus was not e-mailed: The mail server refused it.");
  });

  it("signs a round answered on the page with the guest's name, on the team's screens", () => {
    const r = { id: "r", round_no: 2, answered_by: null } as unknown as WallRound;
    const [named] = withGuestNames([r], { rounds: [{ round_no: 2, answered_name: "Dana Whitfield" }] });
    expect(answeredBy(named, () => "The system")).toBe("Dana Whitfield (invited, on the approval page)");
    expect(answeredBy({ answered_by: "m1", answered_name: null }, (id) => `member ${id}`)).toBe("member m1");
    expect(withGuestNames([r], null)).toEqual([r]);
  });
});

describe("the approval page's e-mails and history", () => {
  const wall = { code: "DW-031", account_name: "Northgate" };

  it("invites to approve or to see, with the round and the one link", () => {
    const m = guestInviteMail({ sender: "Gabriela Sousa", role: "approver", wall, round: { round_no: 2, files: 3 }, link: "https://x/approval/t" });
    expect(m.subject).toBe("Renderings for your approval: Northgate (DW-031)");
    expect(m.text).toContain("Gabriela Sousa sent you the renderings of Northgate (DW-031) to approve.");
    expect(m.text).toContain("https://x/approval/t");
    expect(m.text).toContain("3 files");
    const v = guestInviteMail({ sender: "Gabriela Sousa", role: "viewer", wall, round: null, link: "https://x/approval/t" });
    expect(v.subject).toBe("Renderings to see: Northgate (DW-031)");
    expect(v.text).toContain("to see.");
  });

  it("tells the owner the answer and Design the words, saying it was somebody invited", () => {
    const a = guestAnswerMail({ wall, guest: "Dana Whitfield", answer: "approved", round: 2, words: null, link: "https://x/walls/w" });
    expect(a.subject).toBe("Approved: Northgate (DW-031)");
    expect(a.text).toContain("Dana Whitfield (invited) approved round 2 on the approval page.");
    const c = guestChangesMail({ wall, guest: "Dana Whitfield", stepNo: 2, stepName: "Design & Rendering", round: 2, words: "Darker wood", toTeam: false, link: "https://x/walls/w" });
    expect(c.text).toContain("changes requested. 2 · Design & Rendering is open again and is with you.");
    expect(c.text).toContain("Darker wood");
  });

  it("writes the history line in the guest's name", () => {
    const ctx = { people: [], defs: [], teams: [] } as unknown as Parameters<typeof eventLine>[1];
    const ev = (kind: string, params: Record<string, unknown>) =>
      ({ id: "e", wall_id: "w", step_no: 3, kind, params, actor_id: null, created_at: "2026-12-12T10:00:00Z", seq: 1 }) as unknown as Parameters<typeof eventLine>[0];
    expect(eventLine(ev("approval_approved", { round: 2, guest: "Dana Whitfield" }), ctx)).toBe(
      "Dana Whitfield (invited) approved round 2 on the approval page",
    );
    expect(eventLine(ev("approval_changes", { round: 1, guest: "Dana Whitfield", words: "Darker" }), ctx)).toBe(
      "Dana Whitfield (invited) asked for changes on the approval page (round 1): “Darker”",
    );
  });
});
