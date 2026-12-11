// WHO MAY PASS, decided in one place so it can be read and tested without a
// request. The middleware asks Supabase whether a session exists, then asks
// here what to do with the answer.
//
// THE GOOGLE RETURN (Andre, 2026-10-14: "when we login in the platform using
// google button the platform does not load ... until a refresh"). Google sends
// the person back to the site root with ?code=…, and the session does not
// exist yet — it is minted by exchanging that code. Before this, the gate saw
// no session, bounced /?code=… to /login?code=…, the browser client exchanged
// the code there and set the cookies, and nothing navigated away: the login
// page sat still until a refresh let the gate see the new cookies. Now a code
// with no session is exchanged server-side, wherever it landed, and the person
// is sent on with the code stripped. A code WITH a session is the calendar
// Connect flow on /settings/google, which the browser finishes itself.

// THE WAY BACK (agent connectors): the OAuth server sends a person to
// /oauth/consent. A stranger is sent to login with `next` set to that page and
// login brings them back. `next` is only honoured when it IS the consent page,
// so it can never become an open redirect.
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/oauth/consent")) return null;
  if (raw.startsWith("//") || raw.includes("\\")) return null;
  const rest = raw.slice("/oauth/consent".length);
  if (rest !== "" && !rest.startsWith("?") && !rest.startsWith("/")) return null;
  return raw;
}

// THE INVITATION'S LINK (2026-12-07). `/invite/<token>` is the one page besides
// login a stranger may open: whoever holds the link holds the mailbox it was
// sent to, and has no session yet. Its three server routes are open the same
// way; each checks the link itself. When the person chooses Google, the
// sign-in service may bring them back to the front page instead of the link's
// page; the link they were taking up is remembered in a cookie, and from the
// two places Google can leave them they are sent on to it.
/** What a link's token looks like: 32 bytes in base64url. Nothing else is ever put in a path. */
export const INVITE_TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** The cookie that remembers, for ten minutes, the link being taken up with Google. */
export const INVITE_COOKIE = "mx_invite";

export type GateDecision =
  | { kind: "pass" }
  | { kind: "redirect"; pathname: "/" | "/login" | "/walls" | `/invite/${string}`; next?: string }
  | { kind: "exchange" };

export function gate(req: {
  pathname: string;
  search: string;
  signedIn: boolean;
  code: string | null;
  /** The session's token carries `wall_only` (role `wall`): Display Walls and
   *  nothing else. The database refuses them the rest; this keeps them from
   *  landing on screens that would only be empty. */
  wallOnly?: boolean;
  /** The link being taken up with Google, from its cookie. */
  invite?: string | null;
}): GateDecision {
  const isLogin = req.pathname.startsWith("/login");
  const isInvite = req.pathname.startsWith("/invite/") || req.pathname.startsWith("/api/walls/invite/");
  // THE APPROVAL PAGE (2026-12-11). `/approval/<token>` is opened by somebody
  // invited from outside, by a personal link, with no session ever. Its two
  // routes (the page, the answer) check the link themselves on every request.
  const isApproval =
    req.pathname.startsWith("/approval/") ||
    req.pathname === "/api/walls/approval/peek" ||
    req.pathname === "/api/walls/approval/answer";
  if (!req.signedIn && req.code) return { kind: "exchange" };
  if (!req.signedIn && (isInvite || isApproval)) return { kind: "pass" };
  if (
    req.signedIn &&
    req.invite &&
    INVITE_TOKEN.test(req.invite) &&
    (req.pathname === "/" || req.pathname === "/walls")
  ) {
    return { kind: "redirect", pathname: `/invite/${req.invite}` };
  }
  if (!req.signedIn && !isLogin) {
    return req.pathname.startsWith("/oauth/")
      ? { kind: "redirect", pathname: "/login", next: req.pathname + req.search }
      : { kind: "redirect", pathname: "/login" };
  }
  if (req.signedIn && req.wallOnly) {
    // The module's pages, and the module's own server routes (the shipping
    // alert): a redirect there would answer a fetch with a page.
    const inside =
      req.pathname === "/walls" ||
      req.pathname.startsWith("/walls/") ||
      req.pathname.startsWith("/api/walls/") ||
      isInvite ||
      isApproval;
    // The files a page is made of (icons, the manifest) are nobody's secret.
    // Only those: a dot at the end of any other path opens nothing.
    const file = /^\/(icons\/)?[^/]+\.[a-z0-9]{2,5}$/i.test(req.pathname);
    return inside || file ? { kind: "pass" } : { kind: "redirect", pathname: "/walls" };
  }
  if (req.signedIn && isLogin) {
    const next = safeNext(new URLSearchParams(req.search).get("next"));
    return next
      ? { kind: "redirect", pathname: "/", next }
      : { kind: "redirect", pathname: "/" };
  }
  return { kind: "pass" };
}
