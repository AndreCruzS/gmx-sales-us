import { describe, expect, it } from "vitest";
import {
  chatRows,
  chatTick,
  dayLabel,
  mentionedIds,
  mergeMessage,
  reactionChips,
  typingLabel,
  unreadTotals,
  type ChatMessage,
} from "../chat";
import type { WallPerson } from "../types";

const person = (id: string, full_name: string | null, over: Partial<WallPerson> = {}): WallPerson => ({
  membership_id: id,
  full_name,
  role: "wall",
  active: true,
  is_member: true,
  is_admin: false,
  team_ids: [],
  ...over,
});
const people = [
  person("m-alex", "Alex Mattos"),
  person("m-gabi", "Gabriela Sousa"),
  person("m-kelcy", "Kelcy Design"),
  person("m-gone", "Old Member", { active: false }),
  person("m-rep", "TJ Rep", { is_member: false }),
];

const msg = (id: string, author: string, at: string, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  wall_id: "w1",
  author_id: author,
  body: id,
  mentions: [],
  reactions: {},
  created_at: at,
  ...over,
});
// Local times, so the day lines do not move with the machine's zone.
const at = (d: string, t: string) => new Date(`${d}T${t}`).toISOString();
const now = new Date("2026-12-11T15:00:00");

describe("chatRows", () => {
  it("opens each day with its line and groups one person's run", () => {
    const rows = chatRows(
      [
        msg("a", "m-alex", at("2026-12-10", "09:00:00")),
        msg("b", "m-alex", at("2026-12-10", "09:01:30")),
        msg("c", "m-alex", at("2026-12-10", "09:04:00")),
        msg("d", "m-gabi", at("2026-12-10", "09:04:10")),
        msg("e", "m-gabi", at("2026-12-11", "08:00:00")),
      ],
      { me: "m-gabi", readAt: null, now },
    );
    expect(rows.map((r) => (r.kind === "day" ? `day:${r.label}` : r.kind === "new" ? "new" : `${r.message.id}:${r.head}:${r.mine}`))).toEqual([
      "day:Yesterday",
      "a:true:false",
      "b:false:false", // the same person within two minutes: no second name
      "c:true:false", // later than that: the name again
      "d:true:true",
      "day:Today",
      "e:true:true", // a new day opens a new run
    ]);
  });

  it("puts one New line before the first message of somebody else I have not read", () => {
    const rows = chatRows(
      [
        msg("a", "m-alex", at("2026-12-11", "09:00:00")),
        msg("b", "m-gabi", at("2026-12-11", "09:10:00")),
        msg("c", "m-alex", at("2026-12-11", "09:20:00")),
        msg("d", "m-alex", at("2026-12-11", "09:20:30")),
      ],
      { me: "m-gabi", readAt: at("2026-12-11", "09:05:00"), now },
    );
    expect(rows.map((r) => (r.kind === "message" ? `${r.message.id}:${r.head}` : r.kind))).toEqual([
      "day",
      "a:true",
      "b:true",
      "new",
      "c:true",
      "d:false",
    ]);
  });

  it("does not announce as New what arrives while the panel is open", () => {
    const list = [
      msg("a", "m-alex", at("2026-12-11", "09:00:00")),
      msg("b", "m-alex", at("2026-12-11", "09:30:00")), // arrived after the panel opened with "a"
    ];
    const open = { me: "m-gabi", readAt: at("2026-12-11", "09:10:00"), upTo: at("2026-12-11", "09:00:00"), now };
    expect(chatRows(list, open).some((r) => r.kind === "new")).toBe(false);
    // and what was already there unread keeps its line
    expect(chatRows(list, { ...open, readAt: at("2026-12-11", "08:00:00") }).map((r) => r.kind)).toEqual([
      "day",
      "new",
      "message",
      "message",
    ]);
  });

  it("has no New line when everything was read, or when only I wrote since", () => {
    const list = [msg("a", "m-alex", at("2026-12-11", "09:00:00")), msg("b", "m-gabi", at("2026-12-11", "09:10:00"))];
    expect(chatRows(list, { me: "m-gabi", readAt: at("2026-12-11", "09:05:00"), now }).some((r) => r.kind === "new")).toBe(false);
    expect(chatRows(list, { me: "m-gabi", readAt: null, now }).some((r) => r.kind === "new")).toBe(false);
  });
});

describe("dayLabel", () => {
  it("says Today, Yesterday, then the date", () => {
    expect(dayLabel(at("2026-12-11", "00:10:00"), now)).toBe("Today");
    expect(dayLabel(at("2026-12-10", "23:50:00"), now)).toBe("Yesterday");
    expect(dayLabel(at("2026-12-08", "10:00:00"), now)).toBe("Tue 8 Dec");
    expect(dayLabel(at("2025-12-08", "10:00:00"), now)).toBe("Mon 8 Dec 2025");
  });
});

describe("mergeMessage", () => {
  it("adds a new message in time order and replaces one it already has", () => {
    const a = msg("a", "m-alex", at("2026-12-11", "09:00:00"));
    const c = msg("c", "m-alex", at("2026-12-11", "09:20:00"));
    const b = msg("b", "m-gabi", at("2026-12-11", "09:10:00"));
    expect(mergeMessage([a, c], b).map((m) => m.id)).toEqual(["a", "b", "c"]);
    const again = mergeMessage([a, b, c], { ...b, reactions: { "👍": ["m-alex"] } });
    expect(again.map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(again[1].reactions).toEqual({ "👍": ["m-alex"] });
  });
});

describe("mentionedIds", () => {
  it("gives the ids of the people named, once each, never mine", () => {
    expect(mentionedIds("@Kelcy Design and @Alex Mattos, also @Kelcy Design", people, "m-gabi").sort()).toEqual([
      "m-alex",
      "m-kelcy",
    ]);
    expect(mentionedIds("@Gabriela Sousa talking to myself", people, "m-gabi")).toEqual([]);
  });
  it("names nobody who left or is outside the module, and no e-mail address", () => {
    expect(mentionedIds("@Old Member @TJ Rep mail alex@Alex Mattos", people, "m-gabi")).toEqual([]);
  });
});

describe("reactionChips", () => {
  it("lists the emoji somebody holds, in the fixed order, with who and whether I do", () => {
    expect(reactionChips({ "✅": ["m-gabi"], "👍": ["m-alex", "m-gabi", "m-x"], "😂": [] }, "m-gabi", people)).toEqual([
      { emoji: "👍", count: 3, mine: true, names: "Alex Mattos, Gabriela Sousa, Someone" },
      { emoji: "✅", count: 1, mine: true, names: "Gabriela Sousa" },
    ]);
    expect(reactionChips({ "👍": ["m-alex"] }, "m-gabi", people)[0].mine).toBe(false);
  });
  it("ignores what is not one of the six", () => {
    expect(reactionChips({ "💩": ["m-alex"] }, "m-gabi", people)).toEqual([]);
  });
});

describe("typingLabel", () => {
  it("names one, two, then counts", () => {
    expect(typingLabel([])).toBe("");
    expect(typingLabel(["Alex Mattos"])).toBe("Alex is typing…");
    expect(typingLabel(["Alex Mattos", "Gabriela Sousa"])).toBe("Alex and Gabriela are typing…");
    expect(typingLabel(["Alex Mattos", "Gabriela Sousa", "Kelcy Design"])).toBe("3 people are typing…");
  });
});

describe("unreadTotals", () => {
  it("adds up what is new and how often I was called", () => {
    expect(
      unreadTotals([
        { wall_id: "w1", unread: 3, mentions: 1, code: "DW-001", name: "A" },
        { wall_id: "w2", unread: 2, mentions: 0, code: "DW-002", name: "B" },
      ]),
    ).toEqual({ unread: 5, mentions: 1 });
    expect(unreadTotals([])).toEqual({ unread: 0, mentions: 0 });
  });
});

describe("chatTick", () => {
  const mine = msg("a", "m-gabi", at("2026-12-11", "09:00:00"));
  const before = at("2026-12-11", "08:00:00");
  const after = at("2026-12-11", "09:30:00");
  it("is one check while nobody has read it", () => {
    expect(chatTick(mine, [], "m-gabi", people)).toEqual({ state: "sent", label: "Sent" });
    expect(chatTick(mine, [{ membership_id: "m-alex", last_read_at: before }], "m-gabi", people).state).toBe("sent");
  });
  it("is two checks when somebody has, and says who", () => {
    const seen = [
      { membership_id: "m-alex", last_read_at: after },
      { membership_id: "m-kelcy", last_read_at: before },
    ];
    expect(chatTick(mine, seen, "m-gabi", people)).toEqual({ state: "seen", label: "Seen by Alex" });
  });
  it("is the yellow two when everybody in the chat has", () => {
    const seen = [
      { membership_id: "m-kelcy", last_read_at: after },
      { membership_id: "m-alex", last_read_at: after },
      { membership_id: "m-gabi", last_read_at: before }, // my own line never counts
    ];
    expect(chatTick(mine, seen, "m-gabi", people)).toEqual({ state: "all", label: "Seen by everyone: Alex, Kelcy" });
  });
  it("waits for somebody the message calls, even if they never opened the chat", () => {
    const called = { ...mine, mentions: ["m-kelcy"] };
    const seen = [{ membership_id: "m-alex", last_read_at: after }];
    expect(chatTick(called, seen, "m-gabi", people).state).toBe("seen");
    expect(chatTick(called, [...seen, { membership_id: "m-kelcy", last_read_at: after }], "m-gabi", people).state).toBe("all");
  });
});
