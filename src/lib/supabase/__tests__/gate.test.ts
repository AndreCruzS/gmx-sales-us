import { describe, expect, it } from "vitest";
import { gate as rawGate, safeNext } from "../gate";

const gate = (r: {
  pathname: string;
  signedIn: boolean;
  code: string | null;
  search?: string;
  wallOnly?: boolean;
  invite?: string | null;
}) =>
  rawGate({ search: "", ...r });

describe("the auth gate (Andre, 2026-10-14: Google sign-in sat on the page until a refresh)", () => {
  it("lets a signed-in person through to any page", () => {
    expect(gate({ pathname: "/contacts", signedIn: true, code: null })).toEqual({ kind: "pass" });
  });

  it("sends a stranger to the login page", () => {
    expect(gate({ pathname: "/", signedIn: false, code: null })).toEqual({
      kind: "redirect",
      pathname: "/login",
    });
    expect(gate({ pathname: "/contacts", signedIn: false, code: null })).toEqual({
      kind: "redirect",
      pathname: "/login",
    });
  });

  it("keeps a stranger on the login page", () => {
    expect(gate({ pathname: "/login", signedIn: false, code: null })).toEqual({ kind: "pass" });
  });

  it("sends a signed-in person away from the login page", () => {
    expect(gate({ pathname: "/login", signedIn: true, code: null })).toEqual({
      kind: "redirect",
      pathname: "/",
    });
  });

  it("a stranger coming back from Google with a code gets it exchanged, wherever it landed", () => {
    // Google hands the code to the site root; before this it was bounced to
    // /login?code=…, exchanged in the browser, and nobody moved off /login.
    expect(gate({ pathname: "/", signedIn: false, code: "abc" })).toEqual({ kind: "exchange" });
    expect(gate({ pathname: "/login", signedIn: false, code: "abc" })).toEqual({ kind: "exchange" });
  });

  it("a signed-in person with a code is the calendar Connect flow, which the browser finishes", () => {
    expect(gate({ pathname: "/settings/google", signedIn: true, code: "abc" })).toEqual({
      kind: "pass",
    });
  });

  it("a stranger at the consent page is sent to login carrying the way back", () => {
    expect(
      gate({ pathname: "/oauth/consent", search: "?authorization_id=abc", signedIn: false, code: null }),
    ).toEqual({ kind: "redirect", pathname: "/login", next: "/oauth/consent?authorization_id=abc" });
  });

  it("a stranger at an ordinary page gets no way back", () => {
    expect(gate({ pathname: "/visits", search: "?x=1", signedIn: false, code: null })).toEqual({
      kind: "redirect",
      pathname: "/login",
    });
  });

  it("a signed-in person on login with a consent next is sent there", () => {
    expect(
      gate({
        pathname: "/login",
        search: "?next=/oauth/consent?authorization_id=abc",
        signedIn: true,
        code: null,
      }),
    ).toEqual({ kind: "redirect", pathname: "/", next: "/oauth/consent?authorization_id=abc" });
  });

  it("a foreign next is ignored", () => {
    expect(
      gate({ pathname: "/login", search: "?next=https://evil.com", signedIn: true, code: null }),
    ).toEqual({ kind: "redirect", pathname: "/" });
  });
});

describe("safeNext", () => {
  it("allows only the consent page", () => {
    expect(safeNext("/oauth/consent?authorization_id=abc")).toBe("/oauth/consent?authorization_id=abc");
    expect(safeNext("/oauth/consent")).toBe("/oauth/consent");
    expect(safeNext(null)).toBeNull();
    expect(safeNext("/visits")).toBeNull();
    expect(safeNext("https://evil.com")).toBeNull();
    expect(safeNext("//evil.com/oauth/consent")).toBeNull();
    // A real backslash (in a JS literal "\\" is one character).
    expect("/oauth/consent\\..\\evil").toContain("\\");
    expect(safeNext("/oauth/consent\\..\\evil")).toBeNull();
    expect(safeNext("/oauth/consent?x=\\evil")).toBeNull();
    expect(safeNext("/oauth/consentx")).toBeNull();
  });
});

// Display Walls (2026-12-02): a person whose role is `wall` has the module and
// nothing else. The database is what refuses them the rest (tests/38); the
// gate only keeps them from landing on screens that would be empty.
describe("a wall-only session stays inside /walls", () => {
  const wall = (pathname: string) => gate({ pathname, signedIn: true, code: null, wallOnly: true });
  const toWalls = { kind: "redirect", pathname: "/walls" };

  it("is sent to the module from Home and from any sales screen", () => {
    expect(wall("/")).toEqual(toWalls);
    expect(wall("/accounts/abc")).toEqual(toWalls);
    expect(wall("/tasks")).toEqual(toWalls);
    expect(wall("/settings/ai-connector")).toEqual(toWalls);
  });
  it("and from the API routes, the consent page and the login page", () => {
    expect(wall("/api/voice/process")).toEqual(toWalls);
    expect(wall("/oauth/consent")).toEqual(toWalls);
    expect(wall("/login")).toEqual(toWalls);
  });
  it("passes inside the module", () => {
    expect(wall("/walls")).toEqual({ kind: "pass" });
    expect(wall("/walls/abc")).toEqual({ kind: "pass" });
    expect(wall("/walls/new")).toEqual({ kind: "pass" });
  });

  it("reaches the module's own server routes, and no other", () => {
    // The shipping alert is sent by a server route; the person completing the
    // shipping step is usually wall-only, and a redirect would hand her an HTML
    // page where an answer was expected.
    expect(wall("/api/walls/shipping-alert")).toEqual({ kind: "pass" });
    expect(wall("/api/walls")).toEqual(toWalls);
    expect(wall("/api/wallsomething")).toEqual(toWalls);
    expect(wall("/api/email/sync")).toEqual(toWalls);
    expect(wall("/api/voice/process")).toEqual(toWalls);
  });
  it("is not fooled by a path that merely starts the same", () => {
    expect(wall("/wallstreet")).toEqual(toWalls);
  });
  it("still gets the files a page is made of", () => {
    expect(wall("/icons/icon-192.png")).toEqual({ kind: "pass" });
    expect(wall("/icon.svg")).toEqual({ kind: "pass" });
  });
  it("but a dot at the end of a sales path opens nothing (review, 2026-12-03)", () => {
    expect(wall("/accounts/abc.pdf")).toEqual(toWalls);
    expect(wall("/settings/google.abc")).toEqual(toWalls);
    expect(wall("/api/x.json")).toEqual(toWalls);
    expect(wall("/api/voice/process.json")).toEqual(toWalls);
  });
  it("everybody else walks into the module like any other screen", () => {
    expect(gate({ pathname: "/walls", signedIn: true, code: null })).toEqual({ kind: "pass" });
    expect(gate({ pathname: "/walls", signedIn: true, code: null, wallOnly: false })).toEqual({ kind: "pass" });
  });
  it("a stranger is still a stranger", () => {
    expect(gate({ pathname: "/walls", signedIn: false, code: null, wallOnly: true })).toEqual({
      kind: "redirect",
      pathname: "/login",
    });
  });
});

describe("the invitation's link (2026-12-07): its page is open to a stranger, and Google comes back to it", () => {
  const token = "Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmF";

  it("lets a stranger open the link's page and speak to its routes", () => {
    expect(gate({ pathname: `/invite/${token}`, signedIn: false, code: null })).toEqual({ kind: "pass" });
    expect(gate({ pathname: "/api/walls/invite/peek", signedIn: false, code: null })).toEqual({ kind: "pass" });
  });

  it("opens nothing else of the module to a stranger", () => {
    expect(gate({ pathname: "/api/walls/people/invite", signedIn: false, code: null })).toEqual({
      kind: "redirect",
      pathname: "/login",
    });
    expect(gate({ pathname: "/invited", signedIn: false, code: null })).toEqual({ kind: "redirect", pathname: "/login" });
  });

  it("still mints the session first when Google comes back to the link's page", () => {
    expect(gate({ pathname: `/invite/${token}`, signedIn: false, code: "abc" })).toEqual({ kind: "exchange" });
  });

  it("lets a wall-only person open a link (a sign-in link is theirs)", () => {
    expect(gate({ pathname: `/invite/${token}`, signedIn: true, code: null, wallOnly: true })).toEqual({ kind: "pass" });
  });

  it("sends somebody who came back from Google to the front page on to the link they were taking up", () => {
    expect(gate({ pathname: "/", signedIn: true, code: null, invite: token })).toEqual({
      kind: "redirect",
      pathname: `/invite/${token}`,
    });
    expect(gate({ pathname: "/walls", signedIn: true, code: null, wallOnly: true, invite: token })).toEqual({
      kind: "redirect",
      pathname: `/invite/${token}`,
    });
  });

  it("does that only from where Google leaves them, and only for something shaped like a link", () => {
    expect(gate({ pathname: "/accounts", signedIn: true, code: null, invite: token })).toEqual({ kind: "pass" });
    expect(gate({ pathname: `/invite/${token}`, signedIn: true, code: null, invite: token })).toEqual({ kind: "pass" });
    expect(gate({ pathname: "/", signedIn: true, code: null, invite: "../login" })).toEqual({ kind: "pass" });
    expect(gate({ pathname: "/", signedIn: false, code: null, invite: token })).toEqual({
      kind: "redirect",
      pathname: "/login",
    });
  });
});

describe("the approval page's personal link", () => {
  const token = "A".repeat(43);

  it("lets a stranger open the page and its two routes, and nothing beside them", () => {
    expect(gate({ pathname: `/approval/${token}`, search: "", signedIn: false, code: null })).toEqual({ kind: "pass" });
    expect(gate({ pathname: "/api/walls/approval/peek", search: "", signedIn: false, code: null })).toEqual({ kind: "pass" });
    expect(gate({ pathname: "/api/walls/approval/answer", search: "", signedIn: false, code: null })).toEqual({ kind: "pass" });
    // The team's routes are behind the sign-in like everything else.
    for (const pathname of ["/api/walls/approval/invite", "/api/walls/approval/view", "/walls/x/approval", "/approvals"]) {
      expect(gate({ pathname, search: "", signedIn: false, code: null })).toEqual({ kind: "redirect", pathname: "/login" });
    }
  });

  it("lets somebody of the module who is signed in open a link too", () => {
    expect(gate({ pathname: `/approval/${token}`, search: "", signedIn: true, code: null, wallOnly: true })).toEqual({ kind: "pass" });
  });
});
