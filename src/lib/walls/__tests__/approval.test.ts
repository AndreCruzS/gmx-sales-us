import { describe, expect, it } from "vitest";
import {
  approvedRound,
  approvedView,
  changesStanding,
  lastRound,
  nothingToSend,
  roundAnswerLabel,
  roundGroups,
  roundView,
  sentName,
  waitingRound,
} from "../approval";
import type { WallFile, WallRound } from "../types";

const round = (no: number, over: Partial<WallRound> = {}): WallRound => ({
  id: `r${no}`,
  round_no: no,
  sent_at: `2026-12-0${no}T10:00:00Z`,
  sent_by: "m-kelcy",
  files: [],
  answer: null,
  answered_at: null,
  answered_by: null,
  words: null,
  brought_over: false,
  ...over,
});

const file = (id: string, over: Partial<WallFile> = {}): WallFile => ({
  id,
  doc_id: id,
  version_no: 1,
  kind: "rendering",
  surface_id: null,
  file_name: `${id}.png`,
  mime_type: "image/png",
  size_bytes: 10,
  storage_path: `p/${id}`,
  view_path: null,
  thumb_path: null,
  width_px: null,
  height_px: null,
  created_by: "m-kelcy",
  created_at: "2026-12-01T10:00:00Z",
  ...over,
});

const sent = (f: WallFile) => ({ file_id: f.id, doc_id: f.doc_id, version_no: f.version_no, file_name: f.file_name });

describe("the rounds of Dealer Approval", () => {
  const changes = round(1, { answer: "changes", answered_at: "2026-12-02T10:00:00Z", words: "Darker wood" });
  const replaced = round(2, { answer: "replaced", answered_at: "2026-12-03T10:00:00Z" });
  const waiting = round(3);
  const approved = round(4, { answer: "approved", answered_at: "2026-12-05T10:00:00Z" });

  it("knows the one that waits, the last one, and the one approved last", () => {
    expect(waitingRound([changes, replaced, waiting])?.round_no).toBe(3);
    expect(waitingRound([changes])).toBeNull();
    expect(lastRound([waiting, changes, replaced])?.round_no).toBe(3);
    expect(lastRound([])).toBeNull();
    expect(approvedRound([changes, approved])?.round_no).toBe(4);
    expect(approvedRound([changes, waiting])).toBeNull();
  });

  it("an approval stands only while nothing after it reopened the question", () => {
    const again = round(5, { answer: "changes", answered_at: "2026-12-06T10:00:00Z" });
    // The dealer changed his mind, or was sent something new: nothing is approved now.
    expect(approvedRound([changes, approved, again])).toBeNull();
    expect(approvedRound([approved, round(5)])).toBeNull();
    // A round that was replaced or withdrawn asked nothing the dealer answered.
    expect(approvedRound([approved, round(5, { answer: "replaced", answered_at: "x" })])?.round_no).toBe(4);
    expect(approvedRound([approved, round(5, { answer: "withdrawn", answered_at: "x" })])?.round_no).toBe(4);
    expect(approvedRound([approved, again, round(6, { answer: "approved", answered_at: "y" })])?.round_no).toBe(6);
  });

  it("a request for changes stands until something is sent again", () => {
    expect(changesStanding([changes])?.words).toBe("Darker wood");
    expect(changesStanding([changes, waiting])).toBeNull();
    expect(changesStanding([changes, approved])).toBeNull();
    expect(changesStanding([])).toBeNull();
  });

  it("says each answer in words", () => {
    expect(roundAnswerLabel(waiting)).toBe("Waiting for the dealer");
    expect(roundAnswerLabel(approved)).toBe("Approved");
    expect(roundAnswerLabel(changes)).toBe("Changes requested");
    expect(roundAnswerLabel(replaced)).toBe("Sent again before an answer");
    expect(roundAnswerLabel(round(9, { answer: "withdrawn" }))).toBe("No answer: the step was skipped");
  });
});

describe("roundView — what a round sent, against the files there are now", () => {
  const v1 = file("a1", { doc_id: "a" });
  const v2 = file("a2", { doc_id: "a", version_no: 2, file_name: "Lobby v2.png" });
  const v3 = file("a3", { doc_id: "a", version_no: 3, file_name: "Lobby v3.png" });
  const gone = { file_id: "zz", doc_id: "z", version_no: 1, file_name: "Counter.png" };
  const r = round(1, { files: [sent(v2), gone] });

  it("shows the very version that was sent, though a newer one exists", () => {
    const view = roundView(r, [v1, v2, v3]);
    expect(view.docs.map((d) => [d.docId, d.current.id, d.versions.length])).toEqual([["a", "a2", 1]]);
  });
  it("names what was sent and is no longer there", () => {
    expect(roundView(r, [v1, v2, v3]).gone).toEqual(["Counter.png"]);
  });
});

describe("approvedView — what Marketing's steps see", () => {
  const lobby = file("a1", { doc_id: "a", file_name: "Lobby.png" });
  const lobby2 = file("a2", { doc_id: "a", version_no: 2, file_name: "Lobby v2.png", created_at: "2026-12-06T10:00:00Z" });
  const late = file("b1", { doc_id: "b", file_name: "Late.png", created_at: "2026-12-07T10:00:00Z" });
  const drawing = file("d1", { kind: "drawing" });
  const approved = round(1, { answer: "approved", answered_at: "2026-12-05T10:00:00Z", files: [sent(lobby)] });

  it("is the approved round's renderings, and how many were added since", () => {
    const view = approvedView([approved], [lobby, lobby2, late, drawing]);
    expect(view.approved).toBe(true);
    expect(view.round?.round_no).toBe(1);
    expect(view.docs.map((d) => d.current.id)).toEqual(["a1"]);
    expect(view.addedSince).toBe(2);
  });
  it("is the newest renderings, said not approved, where no round was approved", () => {
    const view = approvedView([round(1)], [lobby, lobby2, late, drawing]);
    expect(view.approved).toBe(false);
    expect(view.round).toBeNull();
    expect(view.docs.map((d) => d.current.id)).toEqual(["a2", "b1"]);
    expect(view.addedSince).toBe(0);
  });
  it("counts a version uploaded after the sending though before the answer: it is not what was approved", () => {
    const early = file("a2", { doc_id: "a", version_no: 2, created_at: "2026-12-04T10:00:00Z" });
    expect(approvedView([approved], [lobby, early]).addedSince).toBe(1);
  });
  it("counts nothing when the round holds the files as they stand, whenever they were uploaded", () => {
    const held = round(1, { answer: "approved", answered_at: "2026-12-05T10:00:00Z", files: [sent(lobby2), sent(late)] });
    expect(approvedView([held], [lobby, lobby2, late]).addedSince).toBe(0);
  });
  it("says so when an approval was opened again: the newest renderings, not approved, and which round it was", () => {
    const again = round(2, { answer: "changes", answered_at: "2026-12-08T10:00:00Z", words: "No" });
    const view = approvedView([approved, again], [lobby, lobby2]);
    expect(view.approved).toBe(false);
    expect(view.reopened?.round_no).toBe(1);
    expect(view.docs.map((d) => d.current.id)).toEqual(["a2"]);
    expect(approvedView([round(1)], [lobby]).reopened).toBeNull();
  });
  it("is empty where there is no rendering at all", () => {
    expect(approvedView([], [drawing]).docs).toEqual([]);
  });
});

describe("nothingToSend — the one thing Send for approval needs", () => {
  it("is a sentence while there is no rendering, and null once there is one", () => {
    expect(nothingToSend([file("d", { kind: "drawing" })])).toBe("Add a rendering first: there is nothing to send yet.");
    expect(nothingToSend([file("r")])).toBeNull();
  });
});

describe("roundGroups — a round's renderings under the folders they were sent from", () => {
  const f = (id: string) =>
    ({
      id,
      doc_id: id,
      version_no: 1,
      kind: "rendering",
      surface_id: null,
      file_name: `${id}.png`,
      mime_type: "image/png",
      size_bytes: 1,
      storage_path: `p/${id}`,
      view_path: null,
      thumb_path: null,
      width_px: null,
      height_px: null,
      created_by: null,
      created_at: "2026-12-09T10:00:00Z",
    }) as const;
  const doc = (id: string) => ({ docId: id, current: f(id), versions: [f(id)] });

  it("puts the top first, then each folder by its path, by where each file was THEN", () => {
    const round = {
      files: [
        { file_id: "a", doc_id: "a", version_no: 1, file_name: "a.png", path: "Lobby / Option A" },
        { file_id: "b", doc_id: "b", version_no: 1, file_name: "b.png", path: null },
        { file_id: "c", doc_id: "c", version_no: 1, file_name: "c.png", path: "Lobby / Option A" },
        { file_id: "d", doc_id: "d", version_no: 1, file_name: "d.png", path: "Kitchen" },
      ],
    };
    const got = roundGroups(round, [doc("a"), doc("b"), doc("c"), doc("d")]);
    expect(got.map((g) => [g.path, g.docs.map((d) => d.docId)])).toEqual([
      ["", ["b"]],
      ["Kitchen", ["d"]],
      ["Lobby › Option A", ["a", "c"]],
    ]);
  });

  it("is one group for a round sent before there were folders", () => {
    const round = { files: [{ file_id: "a", doc_id: "a", version_no: 1, file_name: "a.png" }] };
    expect(roundGroups(round, [doc("a")]).map((g) => g.path)).toEqual([""]);
  });
});

describe("sentName", () => {
  it("names a rendering with the folder it was in when it was sent", () => {
    expect(sentName({ file_name: "View 1.png", path: "Lobby / Option A" })).toBe("Lobby / Option A / View 1.png");
    expect(sentName({ file_name: "Cover.png", path: null })).toBe("Cover.png");
    expect(sentName({ file_name: "Old.png" })).toBe("Old.png");
  });
});

