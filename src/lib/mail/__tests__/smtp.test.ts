import nodemailer from "nodemailer";
import { describe, expect, it } from "vitest";
import { composeMail, mailSettings } from "../smtp";

describe("mailSettings", () => {
  it("is nothing until both the mailbox and its app password are set", () => {
    expect(mailSettings({})).toBeNull();
    expect(mailSettings({ CHANNEL_MAIL_USER: "channel@example.com" })).toBeNull();
    expect(mailSettings({ CHANNEL_MAIL_APP_PASSWORD: "abcd" })).toBeNull();
    expect(mailSettings({ CHANNEL_MAIL_USER: "  ", CHANNEL_MAIL_APP_PASSWORD: "abcd" })).toBeNull();
  });

  it("takes the app password the way Google shows it, in four groups", () => {
    const s = mailSettings({
      CHANNEL_MAIL_USER: " channel@example.com ",
      CHANNEL_MAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
    });
    expect(s).toEqual({ user: "channel@example.com", pass: "abcdefghijklmnop", fromName: "Maximo Channel" });
  });

  it("lets the name on the envelope be chosen", () => {
    expect(
      mailSettings({
        CHANNEL_MAIL_USER: "channel@example.com",
        CHANNEL_MAIL_APP_PASSWORD: "x",
        CHANNEL_MAIL_FROM_NAME: "Maximo Wood",
      })?.fromName,
    ).toBe("Maximo Wood");
  });
});

describe("composeMail", () => {
  const settings = { user: "channel@example.com", pass: "x", fromName: "Maximo Channel" };

  it("sends from the shared mailbox, and answers go to the person who acted", async () => {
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
