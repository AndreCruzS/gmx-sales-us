// A ZIP made in the browser, for "Download all": the files of a drawer in one
// download, each under the name it came with.
//
// The files are STORED, not squeezed — pictures and PDFs already are, so
// squeezing them again costs time and saves nothing. That keeps this to the
// format's three records (a header before each file, the directory, the end
// record) and needs no library. Sizes are 32-bit: a bundle stays under 4 GB,
// which the caller checks before starting.

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * The names the files go under: what a folder path or a Windows file name
 * cannot hold is taken out, and a name that comes twice is numbered before its
 * extension ("IMG_1 (2).jpg") — two phones both call their first photo IMG_1.
 */
export function zipNames(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((raw) => {
    const clean = raw.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim() || "file";
    const dot = clean.lastIndexOf(".");
    const stem = dot > 0 ? clean.slice(0, dot) : clean;
    const ext = dot > 0 ? clean.slice(dot) : "";
    let name = clean;
    for (let n = 2; taken.has(name.toLowerCase()); n += 1) name = `${stem} (${n})${ext}`;
    taken.add(name.toLowerCase());
    return name;
  });
}

/**
 * The names for a zip that keeps FOLDERS: each file under the folders it sits
 * in. Every part is cleaned like a file's name, and a name that comes twice in
 * ONE folder is numbered there — the same name in two folders is two files.
 */
export function zipEntryNames(items: readonly { folders: readonly string[]; name: string }[]): string[] {
  const clean = (raw: string, empty: string) => raw.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim() || empty;
  const taken = new Set<string>();
  return items.map((item) => {
    const dir = item.folders.map((f) => clean(f, "folder")).join("/");
    const file = clean(item.name, "file");
    const dot = file.lastIndexOf(".");
    const stem = dot > 0 ? file.slice(0, dot) : file;
    const ext = dot > 0 ? file.slice(dot) : "";
    const at = (name: string) => (dir ? `${dir}/${name}` : name);
    let name = file;
    for (let n = 2; taken.has(at(name).toLowerCase()); n += 1) name = `${stem} (${n})${ext}`;
    taken.add(at(name).toLowerCase());
    return at(name);
  });
}

/** Half of what the format's 32-bit sizes hold: the bundle is built in the browser's memory. */
export const MAX_BUNDLE_BYTES = 2 * 1024 ** 3;

export interface ZipEntry {
  name: string;
  data: Blob;
}

/** One zip holding every entry as it is. Names are expected unique (see zipNames). */
export async function zipStored(entries: ZipEntry[], at: Date = new Date()): Promise<Blob> {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date = (Math.max(0, at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const parts: BlobPart[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = new TextEncoder().encode(entry.name);
    const size = entry.data.size;
    const crc = crc32(new Uint8Array(await entry.data.arrayBuffer()));

    const head = new Uint8Array(30 + name.length);
    const h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true); // version needed
    h.setUint16(6, 0x0800, true); // the name is UTF-8
    h.setUint16(8, 0, true); // stored
    h.setUint16(10, time, true);
    h.setUint16(12, date, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, size, true);
    h.setUint32(22, size, true);
    h.setUint16(26, name.length, true);
    head.set(name, 30);

    const row = new Uint8Array(46 + name.length);
    const r = new DataView(row.buffer);
    r.setUint32(0, 0x02014b50, true);
    r.setUint16(4, 20, true); // made by
    r.setUint16(6, 20, true); // version needed
    r.setUint16(8, 0x0800, true);
    r.setUint16(10, 0, true);
    r.setUint16(12, time, true);
    r.setUint16(14, date, true);
    r.setUint32(16, crc, true);
    r.setUint32(20, size, true);
    r.setUint32(24, size, true);
    r.setUint16(28, name.length, true);
    r.setUint32(42, offset, true); // where this file's header is
    row.set(name, 46);

    parts.push(head, entry.data);
    directory.push(row);
    offset += head.length + size;
  }

  const dirSize = directory.reduce((n, row) => n + row.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, entries.length, true);
  e.setUint16(10, entries.length, true);
  e.setUint32(12, dirSize, true);
  e.setUint32(16, offset, true);

  return new Blob([...parts, ...directory, end], { type: "application/zip" });
}
