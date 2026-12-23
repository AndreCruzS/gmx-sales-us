import { describe, expect, it } from "vitest";
import {
  ACCEPT,
  FILE_KINDS,
  MAX_BYTES,
  canManageKind,
  canWriteKind,
  contentTypeOf,
  documents,
  downloadUrl,
  extOf,
  fileAddFolder,
  filesByStep,
  isImage,
  isVideo,
  moveTarget,
  neighbours,
  pickUploads,
  planFolderUpload,
  shownWhole,
  sizeLabel,
  storagePaths,
  takesFile,
  takesVideo,
  unsigned,
} from "../files";
import type { WallAccess, WallFile, WallFileKind, WallStepDef } from "../types";

const defs: WallStepDef[] = [
  { step_no: 1, key: "general", name: "General & Intake", team_id: "t-sales", sla_days: 14 },
  { step_no: 2, key: "renderings", name: "Design & Rendering", team_id: "t-design", sla_days: 14 },
  { step_no: 3, key: "approval", name: "Dealer Approval", team_id: "t-sales", sla_days: 14 },
  { step_no: 5, key: "takeoff", name: "Take-Off", team_id: "t-ops", sla_days: 14 },
  { step_no: 8, key: "installation", name: "Installation", team_id: "t-inst", sla_days: 14 },
];

const access = (over: Partial<WallAccess>): WallAccess => ({
  member: true,
  admin: false,
  wallOnly: true,
  membershipId: "m1",
  teamIds: [],
  ...over,
});

let n = 0;
const file = (over: Partial<WallFile>): WallFile => {
  n += 1;
  const id = over.id ?? `f${n}`;
  return {
    id,
    doc_id: id,
    version_no: 1,
    kind: "rendering",
    surface_id: null,
    file_name: `${id}.png`,
    mime_type: "image/png",
    size_bytes: 1000,
    storage_path: `o/w/${id}/original.png`,
    view_path: null,
    thumb_path: null,
    width_px: null,
    height_px: null,
    created_by: "m1",
    created_at: `2026-12-01T10:00:${String(n).padStart(2, "0")}Z`,
    ...over,
  };
};

describe("extOf", () => {
  it("takes the file's own extension, lowered", () => {
    expect(extOf("IMG_6399.HEIC", "image/heic")).toBe("heic");
    expect(extOf("Take Off Final.pdf", "application/pdf")).toBe("pdf");
    expect(extOf("weird.name.with.dots.PNG", "image/png")).toBe("png");
  });

  it("falls back on the type when the name has none it can use", () => {
    expect(extOf("no-extension", "image/jpeg")).toBe("jpg");
    expect(extOf("photo.a-very-long-thing", "image/webp")).toBe("webp");
    expect(extOf("sheet", "text/csv")).toBe("csv");
    expect(extOf("mystery", "")).toBe("bin");
  });
});

describe("contentTypeOf", () => {
  it("trusts the browser when it names a type, and the extension when it does not", () => {
    expect(contentTypeOf("a.png", "image/png")).toBe("image/png");
    expect(contentTypeOf("IMG_1.HEIC", "")).toBe("image/heic");
    expect(contentTypeOf("plan.pdf", "")).toBe("application/pdf");
    expect(contentTypeOf("mystery", "")).toBe("application/octet-stream");
  });
});

describe("storagePaths", () => {
  it("is the folder of the file, with its two copies when it has them", () => {
    expect(storagePaths("o", "w", "f", "png", true)).toEqual({
      original: "o/w/f/original.png",
      view: "o/w/f/view.jpg",
      thumb: "o/w/f/thumb.jpg",
    });
    expect(storagePaths("o", "w", "f", "pdf", false)).toEqual({
      original: "o/w/f/original.pdf",
      view: null,
      thumb: null,
    });
  });
});

describe("sizeLabel", () => {
  it("is in the unit a person would say", () => {
    expect(sizeLabel(512)).toBe("512 B");
    expect(sizeLabel(149091)).toBe("146 KB");
    expect(sizeLabel(29_500_000)).toBe("28.1 MB");
  });
});

describe("the drawers", () => {
  it("are fourteen, each with its step and its words", () => {
    expect(Object.keys(FILE_KINDS)).toHaveLength(14);
    expect(FILE_KINDS.checklist).toEqual({ stepKey: "marketing", label: "Checklist", images: false });
    expect(FILE_KINDS.print_order).toEqual({ stepKey: "signage", label: "Print order", images: false });
    expect(FILE_KINDS.marketing).toEqual({ stepKey: "marketing", label: "Initial marketing material", images: false });
    expect(FILE_KINDS.final_marketing).toEqual({ stepKey: "marketing", label: "Final marketing material", images: false });
    expect(FILE_KINDS.rendering).toEqual({ stepKey: "renderings", label: "Renderings", images: false });
    expect(FILE_KINDS.drawing).toEqual({ stepKey: "renderings", label: "Technical drawings & sketches", images: false });
    expect(FILE_KINDS.surface_photo.stepKey).toBe("general");
    expect(FILE_KINDS.before_photo.stepKey).toBe("general");
    expect("final_rendering" in FILE_KINDS).toBe(false);
    expect(FILE_KINDS.completed_photo.images).toBe(true);
    expect(FILE_KINDS.additional.stepKey).toBeNull();
    expect(FILE_KINDS.takeoff.images).toBe(false);
  });

  it("take photos only where a photo is meant, documents elsewhere", () => {
    expect(ACCEPT.surface_photo).not.toContain("pdf");
    expect(ACCEPT.takeoff).toContain("application/pdf");
    expect(ACCEPT.takeoff).toContain(".xlsx");
    expect(ACCEPT.surface_photo).toContain(".heic");
  });

  it("take a video of the place beside step 1's photos, and nowhere else", () => {
    expect(takesVideo("surface_photo")).toBe(true);
    expect(takesVideo("before_photo")).toBe(true);
    expect(ACCEPT.surface_photo).toContain("video/mp4");
    expect(ACCEPT.before_photo).toContain(".mov");
    for (const k of Object.keys(FILE_KINDS) as (keyof typeof FILE_KINDS)[]) {
      if (k === "surface_photo" || k === "before_photo") continue;
      expect(takesVideo(k)).toBe(false);
      expect(ACCEPT[k]).not.toContain("video/");
      expect(ACCEPT[k]).not.toContain(".mp4");
    }
    expect(takesFile("surface_photo", { name: "WhatsApp Video 2026-12-23 at 10.31.34.mp4", type: "video/mp4" })).toBe(true);
    // Windows hands a .mov over with no type at all.
    expect(takesFile("surface_photo", { name: "IMG_0012.MOV", type: "" })).toBe(true);
    expect(takesFile("completed_photo", { name: "walkthrough.mp4", type: "video/mp4" })).toBe(false);
    expect(takesFile("rendering", { name: "walkthrough.mp4", type: "video/mp4" })).toBe(false);
    expect(contentTypeOf("IMG_0012.MOV", "")).toBe("video/quicktime");
    expect(extOf("clip.mp4", "video/mp4")).toBe("mp4");
    expect(isVideo("video/quicktime")).toBe(true);
    expect(isVideo("image/jpeg")).toBe(false);
    expect(MAX_BYTES).toBe(52_428_800);
  });

  it("know an image by its type", () => {
    expect(isImage("image/heic")).toBe(true);
    expect(isImage("application/pdf")).toBe(false);
  });
});

describe("canWriteKind", () => {
  const every = Object.keys(FILE_KINDS) as WallFileKind[];

  it("lets an admin into every drawer", () => {
    expect(every.every((k) => canWriteKind(access({ admin: true }), defs, k))).toBe(true);
  });

  it("lets a team into its own step's drawers, and anyone into the additional documents", () => {
    const design = access({ teamIds: ["t-design"] });
    expect(canWriteKind(design, defs, "rendering")).toBe(true);
    expect(canWriteKind(design, defs, "drawing")).toBe(true);
    expect(canWriteKind(design, defs, "before_photo")).toBe(false);
    expect(canWriteKind(design, defs, "surface_photo")).toBe(false);
    expect(canWriteKind(design, defs, "additional")).toBe(true);
    expect(canWriteKind(design, defs, "takeoff")).toBe(false);
  });

  it("lets step 1's team add the surfaces' photos and the photos before installation, and no drawing", () => {
    const sales = access({ teamIds: ["t-sales"] });
    expect(canWriteKind(sales, defs, "surface_photo")).toBe(true);
    expect(canWriteKind(sales, defs, "before_photo")).toBe(true);
    expect(canWriteKind(sales, defs, "drawing")).toBe(false);
    expect(canManageKind(sales, defs, "surface_photo")).toBe(true);
    expect(canManageKind(access({ teamIds: ["t-design"] }), defs, "surface_photo")).toBe(false);
  });

  it("lets whoever is with a step of the project into that step's drawers", () => {
    const withTwo = access({ stepNos: [2] });
    expect(canWriteKind(withTwo, defs, "drawing")).toBe(true);
    expect(canWriteKind(withTwo, defs, "surface_photo")).toBe(false);
  });

  it("lets nobody outside the module in", () => {
    expect(every.some((k) => canWriteKind(access({ member: false }), defs, k))).toBe(false);
  });
});

describe("canManageKind", () => {
  it("lets the drawer's team remove anything in it", () => {
    expect(canManageKind(access({ teamIds: ["t-design"] }), defs, "rendering")).toBe(true);
    expect(canManageKind(access({ teamIds: ["t-inst"] }), defs, "rendering")).toBe(false);
  });

  it("leaves other people's additional documents to an admin", () => {
    expect(canManageKind(access({ teamIds: ["t-design"] }), defs, "additional")).toBe(false);
    expect(canManageKind(access({ admin: true }), defs, "additional")).toBe(true);
  });

  it("lets step 1's people remove a surface's photo, whoever added it (the surfaces are step 1's since 8 Dec)", () => {
    expect(canManageKind(access({ teamIds: ["t-sales"] }), defs, "surface_photo")).toBe(true);
    expect(canManageKind(access({ stepNos: [1] }), defs, "surface_photo")).toBe(true);
    expect(canManageKind(access({ teamIds: ["t-design"] }), defs, "surface_photo")).toBe(false);
  });
});

describe("documents", () => {
  it("is one per document, the newest version in front, in the order they first arrived", () => {
    const a1 = file({ id: "a1" });
    const b1 = file({ id: "b1" });
    const a2 = file({ id: "a2", doc_id: "a1", version_no: 2 });
    const docs = documents([a2, b1, a1]);
    expect(docs.map((d) => d.docId)).toEqual(["a1", "b1"]);
    expect(docs[0].current.id).toBe("a2");
    expect(docs[0].versions.map((v) => v.version_no)).toEqual([2, 1]);
    expect(docs[1].versions).toHaveLength(1);
  });

  it("makes the one before current when the newest is gone", () => {
    const a1 = file({ id: "a1" });
    const a3 = file({ id: "a3", doc_id: "a1", version_no: 3 });
    expect(documents([a1, a3]).map((d) => d.current.id)).toEqual(["a3"]);
    expect(documents([a1]).map((d) => d.current.id)).toEqual(["a1"]);
  });

  it("still shows a document whose first version was removed", () => {
    const a2 = file({ id: "a2", doc_id: "gone", version_no: 2 });
    expect(documents([a2])[0].current.version_no).toBe(2);
  });
});

describe("the renderings", () => {
  it("are ONE drawer of Design & Rendering, after the technical drawings (the rounds say what was approved)", () => {
    const step2 = (Object.keys(FILE_KINDS) as WallFileKind[]).filter((k) => FILE_KINDS[k].stepKey === "renderings");
    expect(step2).toEqual(["drawing", "rendering"]);
  });

  it("leave step 1 the surfaces' photos and the photos before installation", () => {
    const step1 = (Object.keys(FILE_KINDS) as WallFileKind[]).filter((k) => FILE_KINDS[k].stepKey === "general");
    expect(step1).toEqual(["surface_photo", "before_photo"]);
  });

  it("have their like in Marketing: the initial material, then the final, then the checklist", () => {
    const step4 = (Object.keys(FILE_KINDS) as WallFileKind[]).filter((k) => FILE_KINDS[k].stepKey === "marketing");
    expect(step4).toEqual(["marketing", "final_marketing", "checklist"]);
  });

  it("only Marketing's two drawers trade documents; a rendering stays where it is", () => {
    expect(moveTarget("rendering")).toBeNull();
    expect(moveTarget("marketing")).toBe("final_marketing");
    expect(moveTarget("final_marketing")).toBe("marketing");
    expect(moveTarget("before_photo")).toBeNull();
    expect(moveTarget("takeoff")).toBeNull();
    expect(moveTarget("checklist")).toBeNull();
    expect(moveTarget("additional")).toBeNull();
  });
});

describe("pickUploads", () => {
  const f = (name: string, type = "", webkitRelativePath = "") => ({ name, type, webkitRelativePath });

  it("takes what the drawer accepts and names what it leaves out", () => {
    const got = pickUploads(
      [f("a.png", "image/png"), f("notes.txt", "text/plain"), f("b.pdf", "application/pdf"), f("model.blend")],
      "rendering",
    );
    expect(got.take.map((x) => x.name)).toEqual(["a.png", "b.pdf"]);
    expect(got.skipped).toEqual(["model.blend", "notes.txt"]);
  });

  it("knows a file by its extension when the computer gives no type", () => {
    const got = pickUploads([f("IMG_1.HEIC"), f("Sheet.XLSX"), f("plain")], "takeoff");
    expect(got.take.map((x) => x.name)).toEqual(["IMG_1.HEIC", "Sheet.XLSX"]);
    expect(got.skipped).toEqual(["plain"]);
  });

  it("keeps a photo drawer to photos", () => {
    const got = pickUploads([f("a.jpg", "image/jpeg"), f("b.pdf", "application/pdf")], "before_photo");
    expect(got.take.map((x) => x.name)).toEqual(["a.jpg"]);
    expect(got.skipped).toEqual(["b.pdf"]);
  });

  it("says nothing of what a computer leaves in every folder", () => {
    const got = pickUploads(
      [
        f(".DS_Store"),
        f("Thumbs.db"),
        f("desktop.ini"),
        f("~$Take off.xlsx"),
        f("._a.png", "image/png"),
        f("a.png", "image/png"),
      ],
      "rendering",
    );
    expect(got.take.map((x) => x.name)).toEqual(["a.png"]);
    expect(got.skipped).toEqual([]);
  });

  it("goes through a folder in the order a person reads it, folders within included", () => {
    const got = pickUploads(
      [
        f("10.png", "image/png", "Renders/10.png"),
        f("2.png", "image/png", "Renders/2.png"),
        f("1.png", "image/png", "Renders/Final/1.png"),
        f("1.png", "image/png", "Renders/1.png"),
      ],
      "rendering",
    );
    expect(got.take.map((x) => x.webkitRelativePath)).toEqual([
      "Renders/1.png",
      "Renders/2.png",
      "Renders/10.png",
      "Renders/Final/1.png",
    ]);
  });

  it("hands back nothing from an empty folder", () => {
    expect(pickUploads([], "rendering")).toEqual({ take: [], skipped: [] });
  });
});

describe("filesByStep", () => {
  it("groups by step in order, drawers in theirs, additional last, empty ones left out", () => {
    const groups = filesByStep(
      [
        file({ kind: "rendering" }),
        file({ kind: "surface_photo", surface_id: "s1" }),
        file({ kind: "additional" }),
        file({ kind: "drawing" }),
      ],
      defs,
    );
    expect(groups.map((g) => [g.stepNo, g.kind])).toEqual([
      [1, "surface_photo"],
      [2, "drawing"],
      [2, "rendering"],
      [null, "additional"],
    ]);
  });

  it("counts documents, not versions", () => {
    const a1 = file({ id: "x1", kind: "rendering" });
    const a2 = file({ id: "x2", doc_id: "x1", version_no: 2, kind: "rendering" });
    const groups = filesByStep([a1, a2], defs);
    expect(groups).toHaveLength(1);
    expect(groups[0].docs).toHaveLength(1);
    expect(groups[0].docs[0].current.id).toBe("x2");
  });
});

describe("downloadUrl", () => {
  it("asks the bucket to hand the file over under its own name, not the stored one", () => {
    expect(downloadUrl("http://x/sign/walls/o/w/f/original.pdf?token=abc", "Take Off — rev B.pdf")).toBe(
      "http://x/sign/walls/o/w/f/original.pdf?token=abc&download=Take%20Off%20%E2%80%94%20rev%20B.pdf",
    );
  });
});

describe("unsigned", () => {
  const now = 1_000_000;
  it("asks only for the links it does not hold yet", () => {
    const cache = { "a/thumb.jpg": { url: "u-a", until: now + 30 * 60_000 } };
    expect(unsigned(cache, ["a/thumb.jpg", "b/thumb.jpg"], now)).toEqual(["b/thumb.jpg"]);
  });

  it("asks again for one about to run out", () => {
    const cache = { "a/thumb.jpg": { url: "u-a", until: now + 60_000 } };
    expect(unsigned(cache, ["a/thumb.jpg"], now)).toEqual(["a/thumb.jpg"]);
  });

  it("asks once for a path named twice", () => {
    expect(unsigned({}, ["a", "a"], now)).toEqual(["a"]);
  });
});

describe("neighbours", () => {
  const docs = documents([file({ id: "a" }), file({ id: "b" }), file({ id: "c" })]);

  it("says where a document stands in its drawer and which ones are beside it", () => {
    expect(neighbours(docs, "b")).toEqual({ at: 2, of: 3, prev: "a", next: "c" });
  });

  it("stops at both ends instead of going round", () => {
    expect(neighbours(docs, "a")).toEqual({ at: 1, of: 3, prev: null, next: "b" });
    expect(neighbours(docs, "c")).toEqual({ at: 3, of: 3, prev: "b", next: null });
  });

  it("has nowhere to go from a document that is alone", () => {
    const alone = documents([file({ id: "only" })]);
    expect(neighbours(alone, "only")).toEqual({ at: 1, of: 1, prev: null, next: null });
  });

  it("has nowhere to go from a document the drawer no longer holds", () => {
    expect(neighbours(docs, "gone")).toEqual({ at: 0, of: 3, prev: null, next: null });
  });
});

describe("a thumbnail shown whole", () => {
  it("is a page, which cropped to a square is a few letters of its title", () => {
    expect(shownWhole(file({ kind: "takeoff", mime_type: "application/pdf" }))).toBe(true);
  });

  it("is a sign's artwork, which cropped loses the ends of its words", () => {
    expect(shownWhole(file({ kind: "signage_art", mime_type: "image/png" }))).toBe(true);
    expect(shownWhole(file({ kind: "signage_art", mime_type: "image/jpeg" }))).toBe(true);
  });

  it("is not a photograph: that fills its square", () => {
    expect(shownWhole(file({ kind: "surface_photo", mime_type: "image/jpeg" }))).toBe(false);
    expect(shownWhole(file({ kind: "completed_photo", mime_type: "image/heic" }))).toBe(false);
    expect(shownWhole(file({ kind: "rendering", mime_type: "image/png" }))).toBe(false);
  });
});

describe("the working formats", () => {
  const f = (name: string, type = "", webkitRelativePath = "") => ({ name, type, webkitRelativePath });

  it("go into a drawer of documents, whatever type the computer gives them", () => {
    const got = pickUploads(
      [f("Plan.DWG"), f("Model.skp"), f("Logo.ai", "application/postscript"), f("Wall.psd", "image/vnd.adobe.photoshop"),
       f("Brief.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), f("All.zip", "application/x-zip-compressed"),
       f("Setup.exe", "application/x-msdownload")],
      "drawing",
    );
    expect(got.take.map((x) => x.name)).toEqual(["All.zip", "Brief.docx", "Logo.ai", "Model.skp", "Plan.DWG", "Wall.psd"]);
    expect(got.skipped).toEqual(["Setup.exe"]);
  });

  it("do not go into a drawer of photos", () => {
    const got = pickUploads([f("Wall.psd", "image/vnd.adobe.photoshop"), f("Wall.jpg", "image/jpeg")], "before_photo");
    expect(got.take.map((x) => x.name)).toEqual(["Wall.jpg"]);
    expect(got.skipped).toEqual(["Wall.psd"]);
  });

  it("are stored with no type of their own, so they are handed back as a download", () => {
    expect(contentTypeOf("Plan.dwg", "")).toBe("application/octet-stream");
    expect(contentTypeOf("Wall.PSD", "image/vnd.adobe.photoshop")).toBe("application/octet-stream");
    expect(contentTypeOf("Brief.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe(
      "application/octet-stream",
    );
    expect(contentTypeOf("Sheet.xlsx", "")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(isImage(contentTypeOf("Wall.psd", "image/vnd.adobe.photoshop"))).toBe(false);
  });

  it("are asked for by the file dialog of a document drawer only", () => {
    expect(ACCEPT.drawing).toContain(".dwg");
    expect(ACCEPT.additional).toContain(".zip");
    expect(ACCEPT.before_photo).not.toContain(".psd");
  });
});

describe("planFolderUpload", () => {
  const f = (path: string, type = "") => ({ name: path.split("/").pop() ?? path, type, webkitRelativePath: path });

  it("keeps each file with the folders it sat in, the chosen folder first", () => {
    const got = planFolderUpload(
      [f("Lobby/Option A/View 2.png", "image/png"), f("Lobby/Cover.png", "image/png"), f("Lobby/Option A/View 10.png", "image/png"),
       f("Lobby/Option A/Night/Dark.png", "image/png")],
      "rendering",
    );
    expect(got.take.map((x) => [x.path.join("/"), x.file.name])).toEqual([
      ["Lobby", "Cover.png"],
      ["Lobby/Option A", "View 2.png"],
      ["Lobby/Option A", "View 10.png"],
      ["Lobby/Option A/Night", "Dark.png"],
    ]);
    expect(got.skipped).toEqual([]);
    expect(got.tooDeep).toBeNull();
  });

  it("names what the drawer does not take with the folder it was in, and makes no folder for it", () => {
    const got = planFolderUpload(
      [f("Lobby/Cover.png", "image/png"), f("Lobby/Notes/readme.txt", "text/plain"), f("Lobby/.DS_Store"), f("Lobby/Thumbs.db")],
      "rendering",
    );
    expect(got.take.map((x) => x.path.join("/"))).toEqual(["Lobby"]);
    expect(got.skipped).toEqual(["Lobby/Notes/readme.txt"]);
  });

  it("says how deep the folder goes when it passes ten levels from where it is put", () => {
    const deep = "a/b/c/d/e/f/g/h/i/j/k/file.png";
    expect(planFolderUpload([f(deep, "image/png")], "rendering").tooDeep).toBe(11);
    expect(planFolderUpload([f("a/b/c/file.png", "image/png")], "rendering", 8).tooDeep).toBe(11);
    expect(planFolderUpload([f("a/b/file.png", "image/png")], "rendering", 8).tooDeep).toBeNull();
  });

  it("trims a folder's name the way the module keeps it", () => {
    const got = planFolderUpload([f(" Lobby /Cover.png", "image/png")], "rendering");
    expect(got.take[0].path).toEqual(["Lobby"]);
  });
});

describe("fileAddFolder", () => {
  it("names the folder only when there is one, so a database that has no folders yet still takes the file", () => {
    expect(fileAddFolder("folder-1")).toEqual({ p_folder_id: "folder-1" });
    expect(fileAddFolder(null)).toEqual({});
    expect(fileAddFolder(undefined)).toEqual({});
  });
});

