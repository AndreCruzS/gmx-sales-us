"use client";

// A WALL'S DOCUMENTS. Each one sits in a DRAWER (surface photos, technical drawings,
// renderings, take-off files…) and the drawer belongs to a step. Two places
// show them:
//
//   under a step   that step's drawers (WallStepFiles)
//   "Files"        every drawer of the wall, step by step, then the
//                  additional documents that belong to no step (WallFiles)
//
// A drawer shows who may add to it one button; everyone else just reads.

import { useMemo } from "react";
import { stepLabel } from "@/lib/walls/events";
import { FILE_KINDS, canManageKind, canWriteKind, documents, type WallDocument } from "@/lib/walls/files";
import { lockedFor } from "@/lib/walls/steps";
import type { WallFile, WallFileKind, WallInfo } from "@/lib/walls/types";
import { useWallShell } from "./wall-context";
import { WallDownloadAll } from "./wall-download-all";
import { WallFileGrid } from "./wall-file-grid";
import { WallUpload } from "./wall-upload";

const KINDS = Object.keys(FILE_KINDS) as WallFileKind[];

export function isLocked(wall: Pick<WallInfo, "completed_at" | "archived_at">): boolean {
  return !!wall.completed_at || !!wall.archived_at;
}

/** One drawer: its name, how many documents, the grid, and the button for who may add. */
export function WallDrawer({
  wall,
  kind,
  docs,
  title,
  noUpload = false,
  compact = false,
  onChanged,
}: {
  wall: WallInfo;
  kind: WallFileKind;
  docs: WallDocument[];
  /** What the drawer is called here, when its own name would be read twice on the page. */
  title?: string;
  /** In the list of every drawer, an empty one is a single line: its name and its button. */
  compact?: boolean;
  /** Surface photos are added on their surface, not from a list of every drawer. */
  noUpload?: boolean;
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  // By the drawer's step: a finished project still takes Installation's photos (9 Dec).
  const locked = lockedFor(wall, FILE_KINDS[kind].stepKey);
  const canWrite = !locked && canWriteKind(access, defs, kind);
  if (docs.length === 0 && (!canWrite || noUpload)) return null;
  return (
    <section className="dw-drawer" data-empty={(compact && docs.length === 0) || undefined}>
      <header className="dw-drawer-head">
        <h3 className="dw-label">{title ?? FILE_KINDS[kind].label}</h3>
        {docs.length > 0 && <span className="dw-drawer-n">{docs.length}</span>}
        <WallDownloadAll docs={docs} name={`${wall.code} ${FILE_KINDS[kind].label}`} />
      </header>
      {docs.length === 0 && !compact && <p className="t-hint">Nothing here yet.</p>}
      <WallFileGrid
        wallId={wall.id}
        docs={docs}
        canWrite={canWrite}
        canManage={!locked && canManageKind(access, defs, kind)}
        locked={locked}
        onChanged={onChanged}
      />
      {canWrite && !noUpload && <WallUpload wallId={wall.id} kind={kind} onDone={onChanged} />}
    </section>
  );
}

/** The drawers of one step, under that step. Surface photos live on their surfaces instead. */
export function WallStepFiles({
  wall,
  stepKey,
  files,
  onChanged,
}: {
  wall: WallInfo;
  stepKey: string;
  files: WallFile[];
  onChanged: () => Promise<void>;
}) {
  const docs = useMemo(() => documents(files), [files]);
  const kinds = KINDS.filter((k) => FILE_KINDS[k].stepKey === stepKey && k !== "surface_photo");
  if (kinds.length === 0) return null;
  return (
    <div className="dw-drawers">
      {kinds.map((k) => (
        <WallDrawer
          key={k}
          wall={wall}
          kind={k}
          // An artwork put on a sign piece is shown on its piece, not twice; the
          // drawer under the pieces holds the artwork that belongs to none.
          docs={docs.filter((d) => d.current.kind === k && !d.current.signage_item_id)}
          title={k === "signage_art" ? "Artwork of no piece" : undefined}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}

/** How many DOCUMENTS the wall holds; versions of one document count once. */
export function documentCount(files: WallFile[]): number {
  return new Set(files.map((f) => f.doc_id)).size;
}

/** Every drawer of the wall, step by step, then the additional documents. */
export function WallFiles({
  wall,
  files,
  onChanged,
}: {
  wall: WallInfo;
  files: WallFile[];
  onChanged: () => Promise<void>;
}) {
  const { access, defs } = useWallShell();
  const docs = useMemo(() => documents(files), [files]);
  const of = (k: WallFileKind) => docs.filter((d) => d.current.kind === k);
  // A drawer is listed when it holds something, or when the reader may add to it.
  const shows = (k: WallFileKind) =>
    of(k).length > 0 ||
    (k !== "surface_photo" && !lockedFor(wall, FILE_KINDS[k].stepKey) && canWriteKind(access, defs, k));
  const steps = [...defs]
    .sort((a, b) => a.step_no - b.step_no)
    .map((d) => ({ def: d, kinds: KINDS.filter((k) => FILE_KINDS[k].stepKey === d.key && shows(k)) }))
    .filter((s) => s.kinds.length > 0);

  return (
    <section className="dw-allfiles" aria-label="Files">
      <h2 className="t-section">Files</h2>
      {steps.length === 0 && !shows("additional") && <p className="t-hint">No document yet.</p>}
      {steps.map(({ def, kinds }) => (
        <div key={def.key} className="dw-allfiles-step">
          <h3 className="dw-allfiles-title">{stepLabel(def.step_no, defs)}</h3>
          <div className="dw-drawers">
            {kinds.map((k) => (
              <WallDrawer
                key={k}
                wall={wall}
                kind={k}
                docs={of(k)}
                noUpload={k === "surface_photo"}
                compact
                onChanged={onChanged}
              />
            ))}
          </div>
        </div>
      ))}
      {shows("additional") && (
        <div className="dw-allfiles-step">
          <div className="dw-drawers">
            <WallDrawer wall={wall} kind="additional" docs={of("additional")} compact onChanged={onChanged} />
          </div>
        </div>
      )}
    </section>
  );
}
