import nodemailer from "nodemailer";
import { describe, expect, it } from "vitest";
import { composeMail, mailSettings, transportOptions } from "../smtp";

const base = { EMAIL_USER: "no-reply@example.com", EMAIL_PASS: "abcd efgh ijkl mnop" };

describe("mailSettings", () => {
  it("is nothing until both the mailbox and its password are set", () => {
    expect(mailSettings({})).toBeNull();
    expect(mailSettings({ EMAIL_USER: "no-reply@example.com" })).toBeNull();
    expect(mailSettings({ EMAIL_PASS: "abcd" })).toBeNull();
    expect(mailSettings({ EMAIL_USER: "  ", EMAIL_PASS: "abcd" })).toBeNull();
    expect(mailSettings({ EMAIL_USER: "no-reply@example.com", EMAIL_PASS: "   " })).toBeNull();
  });

  it("takes a Google app password the way Google shows it, in four groups", () => {
    expect(mailSettings({ ...base, EMAIL_USER: " no-reply@example.com " })).toEqual({
      user: "no-reply@example.com",
      pass: "abcdefghijklmnop",
      fromName: "Maximo Channel",
      fromAddress: "no-reply@example.com",
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
    });
  });

  it("leaves any other password as it is written", () => {
    expect(mailSettings({ ...base, EMAIL_PASS: " two words " })?.pass).toBe("two words");
  });

  it("reads the name and the address on the envelope from EMAIL_FROM", () => {
    const s = mailSettings({ ...base, EMAIL_FROM: "Maximo Channel <no-reply@maximowood.com>" });
    expect([s?.fromName, s?.fromAddress]).toEqual(["Maximo Channel", "no-reply@maximowood.com"]);
    const quoted = mailSettings({ ...base, EMAIL_FROM: '"Maximo Wood" <Sales@MaximoWood.com>' });
    expect([quoted?.fromName, quoted?.fromAddress]).toEqual(["Maximo Wood", "sales@maximowood.com"]);
  });

  it("takes an EMAIL_FROM that is only an address, or only a name", () => {
    const address = mailSettings({ ...base, EMAIL_FROM: "alerts@example.com" });
    expect([address?.fromName, address?.fromAddress]).toEqual(["Maximo Channel", "alerts@example.com"]);
    const name = mailSettings({ ...base, EMAIL_FROM: "Maximo Wood" });
    expect([name?.fromName, name?.fromAddress]).toEqual(["Maximo Wood", "no-reply@example.com"]);
  });

  it("goes to the server and the port it is given", () => {
    const s = mailSettings({ ...base, EMAIL_HOST: " smtp.example.com ", EMAIL_PORT: "587" });
    expect([s?.host, s?.port, s?.secure]).toEqual(["smtp.example.com", 587, false]);
  });

  it("falls back to Google's secure port when the port is not a number", () => {
    const s = mailSettings({ ...base, EMAIL_PORT: "smtp" });
    expect([s?.port, s?.secure]).toEqual([465, true]);
  });
});

describe("transportOptions", () => {
  it("opens port 465 encrypted from the first byte", () => {
    const s = mailSettings(base)!;
    expect(transportOptions(s)).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      requireTLS: false,
      auth: { user: "no-reply@example.com", pass: "abcdefghijklmnop" },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
  });

  it("opens port 587 in the clear and refuses to go on without STARTTLS", () => {
    const o = transportOptions(mailSettings({ ...base, EMAIL_PORT: "587" })!);
    expect([o.port, o.secure, o.requireTLS]).toEqual([587, false, true]);
  });
});

describe("composeMail", () => {
  const settings = mailSettings({ ...base, EMAIL_FROM: "Maximo Channel <channel@example.com>" })!;

  it("sends from the address on the envelope, and answers go to the person who acted", async () => {
    const mail = composeMail(settings, {
      to: ["rep@example.com", "installer@example.com"],
      subject: "Shipped: Ganahl Anaheim (DW-070)",
      text: "It left today.",
      replyTo: "gabi@example.com",
    });
    expect(mail.from).toEqual({ name: "Maximo Channel", address: "channel@example.com" });
    expect(mail.replyTo).toBe("gabi@example.com");
    // Through nodemailer's own dry transport: it builds the message and sends nothing.
    const sent = await nodemailer.createTransport({ jsonTransport: true }).sendMail(mail);
    expect(sent.envelope).toEqual({
      from: "channel@example.com",
      to: ["rep@example.com", "installer@example.com"],
    });
  });

  it("carries the brand's mark inside a message whose page shows it, and only then", async () => {
    const plain = composeMail(settings, { to: ["rep@example.com"], subject: "s", text: "t", html: "<p>t</p>" });
    expect("attachments" in plain).toBe(false);
    const branded = composeMail(settings, {
      to: ["rep@example.com"],
      subject: "s",
      text: "t",
      html: '<img src="cid:maximo-badge" alt="Maximo">',
    });
    expect(branded.attachments).toHaveLength(1);
    expect(branded.attachments?.[0]).toMatchObject({
      cid: "maximo-badge",
      contentType: "image/png",
      contentDisposition: "inline",
    });
    // A real PNG, as nodemailer will send it.
    const content = branded.attachments?.[0].content as Buffer;
    expect(content.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    const sent = await nodemailer.createTransport({ jsonTransport: true }).sendMail(branded);
    expect(JSON.parse(sent.message as unknown as string).attachments).toHaveLength(1);
  });

  it("names each address once, however it was written", () => {
    const mail = composeMail(settings, {
      to: ["Rep@Example.com", "rep@example.com ", "", "installer@example.com"],
      subject: "s",
      text: "t",
    });
    expect(mail.to).toEqual(["rep@example.com", "installer@example.com"]);
  });
});

describe("composeMail: what a message carries (the shipment e-mail, 9 Dec)", () => {
  const settings = mailSettings(base)!;
  it("carries a photo to show inside the page and a document to open, beside the brand's mark", async () => {
    const mail = composeMail(settings, {
      to: ["owner@example.com"],
      subject: "Shipped",
      text: "t",
      html: '<img src="cid:photo-1@walls">',
      attachments: [
        { filename: "pallet.jpg", content: Buffer.from("jpg"), contentType: "image/jpeg", cid: "photo-1@walls" },
        { filename: "BOL 4471.pdf", content: Buffer.from("pdf"), contentType: "application/pdf" },
      ],
    });
    const list = (mail as { attachments?: { filename: string; cid?: string; contentDisposition?: string }[] }).attachments ?? [];
    expect(list.map((a) => [a.filename, a.cid ?? null, a.contentDisposition ?? null])).toEqual([
      ["pallet.jpg", "photo-1@walls", "inline"],
      ["BOL 4471.pdf", null, "attachment"],
    ]);
    const sent = await nodemailer.createTransport({ jsonTransport: true }).sendMail(mail);
    expect(sent.envelope.to).toEqual(["owner@example.com"]);
  });
  it("carries nothing when nothing is given", () => {
    const mail = composeMail(settings, { to: ["owner@example.com"], subject: "s", text: "t" });
    expect("attachments" in mail).toBe(false);
  });
});
