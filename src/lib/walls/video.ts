// Display Walls — a video's two pictures, made in the browser.
//
// A video of the place goes to the bucket as it is. So that a grid shows it as
// what it is, and not as a grey tile with three letters, the browser takes ONE
// FRAME of it, a moment in, and makes of that frame the same two JPEGs a photo
// gets (image.ts): the light copy, which is the picture the player wears
// before it plays, and the thumbnail. A video this browser cannot read (an
// iPhone's HEVC outside Safari) has no frame: it is stored all the same and
// shown as a named tile, and plays wherever it can be played.

import { copiesFrom, type ImageCopies } from "./image";

/** How long the browser is given to hand a frame over. */
const PATIENCE_MS = 8000;

/** The moment the frame is taken at: a second in, or a tenth of a short one. A first frame is often black. */
export function posterAt(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(1, duration / 10);
}

/** The frame's two copies; null when this browser cannot read the video. Never throws. */
export async function makeVideoCopies(file: Blob): Promise<Pick<ImageCopies, "view" | "thumb"> | null> {
  if (typeof document === "undefined") return null;
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const frame = new Promise<void>((resolve, reject) => {
      const late = window.setTimeout(() => reject(new Error("no frame in time")), PATIENCE_MS);
      const fail = () => {
        window.clearTimeout(late);
        reject(new Error("unreadable"));
      };
      video.addEventListener("error", fail, { once: true });
      video.addEventListener(
        "loadeddata",
        () => {
          const at = posterAt(video.duration);
          if (at === 0) {
            window.clearTimeout(late);
            resolve();
            return;
          }
          video.addEventListener(
            "seeked",
            () => {
              window.clearTimeout(late);
              resolve();
            },
            { once: true },
          );
          video.currentTime = at;
        },
        { once: true },
      );
    });
    video.src = url;
    await frame;
    if (!video.videoWidth || !video.videoHeight) return null;
    return await copiesFrom(video, video.videoWidth, video.videoHeight);
  } catch {
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
