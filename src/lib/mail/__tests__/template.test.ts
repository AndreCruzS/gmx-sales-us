import { describe, expect, it } from "vitest";
import { MAIL_BADGE_CID } from "../badge";
import { mailTemplate } from "../template";

const input = {
  preheader: "TQL · BOL 4471 · arrives 14 Dec 2026",
  eyebrow: "Shipped · DW-070",
  title: "Ganahl <Anaheim>",
  lead: "Gabriela Sousa marked Shipping & Delivery complete.",
  textLead: "Gabriela Sousa marked Shipping & Delivery complete for Ganahl Anaheim (DW-070).",
  sections: [
    {
      heading: "Shipment",
      rows: [
        { label: "Carrier", value: "TQL" },
        { label: "BOL number", value: "4471", data: true },
        { label: "Special instructions", value: 'Call "Tony" first\nDock 2 & 3' },
      ],
    },
    { heading: "Documents on this step", lines: ["BOL 4471.pdf", "pallet <1>.jpg"] },
    { heading: "Nothing here", rows: [], lines: [] },
  ],
  cta: { label: "Open the project", href: "https://sales.example.com/walls/w1?a=1&b=2" },
  footer: ["Maximo Channel · Display Walls", "A reply goes to Gabriela Sousa."],
};

describe("mailTemplate: the words alone", () => {
  it("reads top to bottom as the page does, a heading over each block", () => {
    expect(mailTemplate(input).text).toBe(
      [
        "Gabriela Sousa marked Shipping & Delivery complete for Ganahl Anaheim (DW-070).",
        "",
        "Shipment",
        "Carrier: TQL",
        "BOL number: 4471",
        'Special instructions: Call "Tony" first',
        "Dock 2 & 3",
        "",
        "Documents on this step",
        "- BOL 4471.pdf",
        "- pallet <1>.jpg",
        "",
        "Open the project: https://sales.example.com/walls/w1?a=1&b=2",
        "",
        "Maximo Channel · Display Walls",
        "A reply goes to Gabriela Sousa.",
      ].join("\n"),
    );
  });

  it("is the lead, the way in and the signature when there is nothing else", () => {
    const bare = mailTemplate({ eyebrow: "e", title: "t", lead: "Something happened.", footer: ["Maximo Channel"] });
    expect(bare.text).toBe("Something happened.\n\nMaximo Channel");
  });
});

describe("mailTemplate: the page", () => {
  const { html } = mailTemplate(input);

  it("is a whole document a mail client can lay out: tables, 600 wide, no script", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('role="presentation"');
    expect(html).toContain("max-width:600px");
    expect(html).not.toMatch(/<script/i);
    expect(html.trimEnd().endsWith("</html>")).toBe(true);
  });

  it("carries the brand's mark as an image of its own, with words behind it", () => {
    expect(html).toContain(`src="cid:${MAIL_BADGE_CID}"`);
    expect(html).toContain('alt="Maximo"');
  });

  it("says the eyebrow, the title and the lead", () => {
    expect(html).toContain("Shipped · DW-070");
    expect(html).toContain("Ganahl &lt;Anaheim&gt;");
    expect(html).toContain("Gabriela Sousa marked Shipping &amp; Delivery complete.");
  });

  it("escapes what people typed, and keeps their line breaks", () => {
    expect(html).toContain("Call &quot;Tony&quot; first<br>Dock 2 &amp; 3");
    expect(html).toContain("pallet &lt;1&gt;.jpg");
    expect(html).not.toContain("<1>");
    expect(html).not.toContain("<Anaheim>");
  });

  it("makes an address somebody typed into a link, and nothing else", () => {
    const page = mailTemplate({
      eyebrow: "e",
      title: "t",
      lead: "l",
      sections: [
        {
          heading: "Shipment",
          rows: [
            {
              label: "Special instructions",
              value: "Track it at https://trax.example.com/t?n=39398955&x=1. Call first <ok>",
            },
            { label: "Carrier", value: "javascript:alert(1) www.example.com" },
          ],
        },
      ],
      footer: ["f"],
    }).html;
    expect(page).toContain(
      '<a href="https://trax.example.com/t?n=39398955&amp;x=1" style="color:#2b2a2a;text-decoration:underline">' +
        "https://trax.example.com/t?n=39398955&amp;x=1</a>. Call first &lt;ok&gt;",
    );
    expect(page).toContain("javascript:alert(1) www.example.com");
    expect(page.match(/<a /g)?.length).toBe(1);
  });

  it("has each block under its heading, and leaves out a block with nothing in it", () => {
    expect(html).toContain("Shipment");
    expect(html).toContain("BOL number");
    expect(html).toContain("Documents on this step");
    expect(html).not.toContain("Nothing here");
  });

  it("has one button, to the address given", () => {
    expect(html).toContain('href="https://sales.example.com/walls/w1?a=1&amp;b=2"');
    expect(html.match(/Open the project/g)?.length).toBe(1);
  });

  it("opens with the line a mail client shows beside the subject, out of sight on the page", () => {
    const at = html.indexOf("TQL · BOL 4471 · arrives 14 Dec 2026");
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(html.indexOf("Shipped · DW-070"));
    expect(html.slice(html.lastIndexOf("<div", at), at)).toContain("display:none");
  });

  it("ends with the signature", () => {
    expect(html.indexOf("A reply goes to Gabriela Sousa.")).toBeGreaterThan(html.indexOf("Open the project"));
  });
});

describe("mailTemplate: a second button and pictures (the shipment e-mail, 9 Dec)", () => {
  const withMore = mailTemplate({
    ...input,
    cta2: { label: "Track the shipment", href: "https://www.estes-express.com/track?pro=1&x=2" },
    images: [
      { cid: "photo-1@walls", alt: 'pallet "front".jpg' },
      { cid: "photo-2@walls", alt: "pallet back.jpg" },
    ],
  });
  it("has the second button beside the first, each to its own address", () => {
    expect(withMore.html).toContain('href="https://www.estes-express.com/track?pro=1&amp;x=2"');
    expect(withMore.html.match(/Track the shipment/g)?.length).toBe(1);
    expect(withMore.html.indexOf("Track the shipment")).toBeLessThan(withMore.html.indexOf("Open the project"));
    expect(withMore.text).toContain("Track the shipment: https://www.estes-express.com/track?pro=1&x=2");
  });
  it("shows each picture from inside the message, with its name behind it", () => {
    expect(withMore.html).toContain('src="cid:photo-1@walls"');
    expect(withMore.html).toContain('alt="pallet &quot;front&quot;.jpg"');
    expect(withMore.html).toContain('src="cid:photo-2@walls"');
  });
  it("has neither when neither is given", () => {
    const plain = mailTemplate(input);
    expect(plain.html).not.toContain("Track the shipment");
    expect(plain.html).not.toContain("cid:photo-");
  });
});
