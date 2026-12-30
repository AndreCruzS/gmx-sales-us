// Say it opens over whatever page one is on (Andre, 2026-12-30: "melhor do que
// abrir uma página gigante com um negocinho no meio"). What it is about comes
// from the link, or else from the dealer that is open on the page.

export interface SayAbout {
  visitId: string | null;
  accountId: string | null;
}

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ACCOUNT_PAGE = new RegExp(`^/accounts/(${ID})(?:/|$)`, "i");
const WHOLE_ID = new RegExp(`^${ID}$`, "i");

/** What a /say link pressed on this page is about. Null when it is not one. */
export function sayAbout(href: string, page: { pathname: string; search: string }): SayAbout | null {
  const [path, query = ""] = href.split("?");
  if (path !== "/say") return null;
  const asked = new URLSearchParams(query);
  const visitId = asked.get("visit");
  const accountId = asked.get("account");
  if (visitId || accountId) return { visitId, accountId };
  // The dealer open on a rep's Home and on Reps is kept in the address.
  const open = new URLSearchParams(page.search).get("dealer");
  return { visitId: null, accountId: ACCOUNT_PAGE.exec(page.pathname)?.[1] ?? (open && WHOLE_ID.test(open) ? open : null) };
}

const SAID = "say:said";

/** Something said was written and sent: the page underneath reads itself again. */
export function said(): void {
  window.dispatchEvent(new Event(SAID));
}

export function onSaid(then: () => void): () => void {
  window.addEventListener(SAID, then);
  return () => window.removeEventListener(SAID, then);
}
