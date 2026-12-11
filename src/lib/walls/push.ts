// A NOTIFICATION ON THE DEVICE when somebody calls me in a project's chat
// (Andre, 11 Dec 2026). What the notification says, worked out on the server
// and read back by the service worker: no database and no browser here.

export interface ChatPush {
  title: string;
  body: string;
  /** Where pressing it goes: the project, with the chat open. */
  url: string;
  /** One notification a project: a second call replaces the first. */
  tag: string;
}

/** The longest stretch of the message a notification carries. */
const BODY_MAX = 140;

export function chatPush(m: {
  author: string;
  code: string | null;
  name: string | null;
  body: string;
  wallId: string;
}): ChatPush {
  const where = [m.code, m.name].filter(Boolean).join(" · ");
  const said = m.body.replace(/\s+/g, " ").trim();
  const cut = said.length > BODY_MAX ? `${said.slice(0, BODY_MAX - 1).trimEnd()}…` : said;
  return {
    title: `${m.author.trim() || "Someone"} mentioned you`,
    body: [where, cut].filter(Boolean).join("\n"),
    url: `/walls/${m.wallId}?chat=1`,
    tag: `wall-chat-${m.wallId}`,
  };
}

/** The push service says this device is gone for good: forget it. */
export function deviceGone(status: number | undefined): boolean {
  return status === 404 || status === 410;
}
