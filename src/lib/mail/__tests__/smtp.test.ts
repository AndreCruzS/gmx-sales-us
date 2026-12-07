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

  it("names each address once, however it was written", () => {
    const mail = composeMail(settings, {
      to: ["Rep@Example.com", "rep@example.com ", "", "installer@example.com"],
      subject: "s",
      text: "t",
    });
    expect(mail.to).toEqual(["rep@example.com", "installer@example.com"]);
  });
});
