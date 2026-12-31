import { describe, expect, it } from "vitest";
import { unstartedOpening, type StepDef } from "../unstarted";
import { cardsOf, originLabel, personLabel } from "../view";

const NOW = new Date("2026-12-31T15:00:00Z");
const DEFS: StepDef[] = [
  { key: "decision_maker", card: "DEALER", position: 1, label: "Decision maker identified", rule: "CONTACT_DECISION_MAKER" },
  { key: "legend", card: "DEALER", position: 2, label: "Legend identified", rule: "CONTACT_LEGEND" },
  { key: "mail_distributor", card: "DISTRIBUTOR", position: 5, label: "Email the distributor", rule: "EMAIL" },
  { key: "portal_registered", card: "MARKETING", position: 7, label: "Registered", rule: "PERSON" },
];
const read = (people: Parameters<typeof unstartedOpening>[2]) => unstartedOpening({ id: "a", name: "Harbor" }, DEFS, people);

describe("the first checks before they are started", () => {
  it("are all there, open and with no deadline", () => {
    const cards = cardsOf(read([]), NOW);
    expect(cards.map((c) => `${c.title} ${c.done}/${c.total} ${c.status}`)).toEqual(["Dealer 0/2 Now", "Distributor 0/1 Later", "Marketing 0/1 Later"]);
    expect(cards.some((c) => c.late)).toBe(false);
  });
  it("show who is already known, as the database will tick it", () => {
    const [who, legend] = read([
      { name: "Joe Park", job_title: null, influence_level: null, is_champion: false },
      { name: "Marta Hill", job_title: " General Manager ", influence_level: "DECISION_MAKER", is_champion: false },
    ]).items;
    expect(personLabel(who)).toBe("Marta Hill, General Manager");
    expect(originLabel(who, NOW)).toBe("Auto · read from contacts");
    expect(legend.done_at).toBeNull();
  });
});
