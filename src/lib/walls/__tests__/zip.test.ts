import { describe, expect, it } from "vitest";
import { crc32, zipEntryNames, zipNames, zipStored } from "../zip";

const bytes = (s: string) => new TextEncoder().encode(s);
const u16 = (b: Uint8Array, at: number) => new DataView(b.buffer).getUint16(at, true);
const u32 = (b: Uint8Array, at: number) => new DataView(b.buffer).getUint32(at, true);

describe("crc32", () => {
  it("gives the check value every zip reader expects", () => {
    expect(crc32(bytes("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe("zipNames", () => {
  it("keeps the names the files came with", () => {
    expect(zipNames(["front.jpg", "plan.pdf"])).toEqual(["front.jpg", "plan.pdf"]);
  });

  it("numbers a name that comes twice, before its extension, whatever the case", () => {
    expect(zipNames(["IMG_1.jpg", "img_1.JPG", "IMG_1.jpg", "notes"])).toEqual([
      "IMG_1.jpg",
      "img_1 (2).JPG",
      "IMG_1 (3).jpg",
      "notes",
    ]);
  });

  it("takes out what a folder path or a Windows file name cannot hold", () => {
    expect(zipNames(["a/b\\c:d*e?.png", "  ", ""])).toEqual(["a_b_c_d_e_.png", "file", "file (2)"]);
  });
});

describe("zipEntryNames", () => {
  it("puts each file under its folders", () => {
    expect(
      zipEntryNames([
        { folders: [], name: "Top.png" },
        { folders: ["Lobby", "Option A"], name: "View 1.png" },
      ]),
    ).toEqual(["Top.png", "Lobby/Option A/View 1.png"]);
  });

  it("numbers a name that comes twice in ONE folder, not across folders", () => {
    expect(
      zipEntryNames([
        { folders: ["A"], name: "View 1.png" },
        { folders: ["B"], name: "View 1.png" },
        { folders: ["a"], name: "view 1.png" },
        { folders: [], name: "View 1.png" },
      ]),
    ).toEqual(["A/View 1.png", "B/View 1.png", "a/view 1 (2).png", "View 1.png"]);
  });

  it("cleans a folder's name like a file's", () => {
    expect(zipEntryNames([{ folders: ["Round: 2?", "  "], name: "a*b.png" }])).toEqual(["Round_ 2_/folder/a_b.png"]);
  });
});

describe("zipStored", () => {
  it("writes each file as it is, then the directory a reader starts from", async () => {
    const one = bytes("first file");
    const two = bytes("the second, with an accent: café");
    const zip = new Uint8Array(
      await (
        await zipStored(
          [
            { name: "one.txt", data: new Blob([one]) },
            { name: "dois café.txt", data: new Blob([two]) },
          ],
          new Date(2026, 11, 4, 15, 30, 10),
        )
      ).arrayBuffer(),
    );

    // The first file: header, name, then its bytes untouched.
    expect(u32(zip, 0)).toBe(0x04034b50);
    expect(u16(zip, 6)).toBe(0x0800); // names are UTF-8
    expect(u16(zip, 8)).toBe(0); // stored, not squeezed: pictures already are
    expect(u32(zip, 14)).toBe(crc32(one));
    expect(u32(zip, 18)).toBe(one.length);
    expect(u32(zip, 22)).toBe(one.length);
    expect(new TextDecoder().decode(zip.slice(30, 37))).toBe("one.txt");
    expect(zip.slice(37, 37 + one.length)).toEqual(one);

    // The end record: two files, and where the directory is.
    const end = zip.length - 22;
    expect(u32(zip, end)).toBe(0x06054b50);
    expect(u16(zip, end + 8)).toBe(2);
    expect(u16(zip, end + 10)).toBe(2);
    const dirAt = u32(zip, end + 16);
    expect(dirAt + u32(zip, end + 12)).toBe(end);

    // The directory's second entry points at the second file's header.
    expect(u32(zip, dirAt)).toBe(0x02014b50);
    const second = dirAt + 46 + u16(zip, dirAt + 28);
    expect(u32(zip, second)).toBe(0x02014b50);
    expect(u32(zip, second + 16)).toBe(crc32(two));
    const at = u32(zip, second + 42);
    expect(at).toBe(30 + 7 + one.length);
    expect(u32(zip, at)).toBe(0x04034b50);
    const nameLen = u16(zip, second + 28);
    expect(new TextDecoder().decode(zip.slice(second + 46, second + 46 + nameLen))).toBe("dois café.txt");
    // 4 Dec 2026, 15:30:10 in the DOS clock every zip carries.
    expect(u16(zip, second + 14)).toBe(((2026 - 1980) << 9) | (12 << 5) | 4);
    expect(u16(zip, second + 12)).toBe((15 << 11) | (30 << 5) | 5);
  });

  it("makes a zip of nothing that is still a zip", async () => {
    const zip = new Uint8Array(await (await zipStored([])).arrayBuffer());
    expect(zip.length).toBe(22);
    expect(u32(zip, 0)).toBe(0x06054b50);
  });
});
