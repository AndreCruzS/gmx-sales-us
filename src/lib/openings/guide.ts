// WHAT EACH CHECK MEANS, shown when it is pressed (Andre, 2026-12-29: "the 4
// steps of the program" has to say which four). The words are Bianca's "After a
// PK" SOP, the same the help page has.

export interface StepGuide {
  text: string;
  points?: readonly string[];
  /** Whose address the e-mail goes to, among the dealer's people. */
  to?: "DECISION_MAKER" | "LEGEND";
}

const GUIDE: Record<string, StepGuide> = {
  decision_maker: {
    text: "The owner, GM, branch manager or sales manager: whoever is in charge of purchasing, or can influence it. Not at the PK? Ask our distribution partner who we need to convince.",
  },
  legend: {
    text: "The person who will take the lead and drive Maximo sales. The one we want and need pushing for it.",
  },
  mail_decision_maker: {
    text: "Reinforce the 4 steps of the Maximo program:",
    points: ["Everyday product", "Display", "Stock", "Product champion"],
    to: "DECISION_MAKER",
  },
  mail_legend: {
    text: "Keep the relationship going:",
    points: ["Schedule a visit", "Schedule a PK with their builders", "Keep in touch", "Ask about future projects"],
    to: "LEGEND",
  },
  mail_distributor: {
    text: "Write to the distributor's sales rep and their manager. For each dealer you visited, say where the account stands.",
  },
  mail_distributor_next: {
    text: "In that same e-mail, say what the next steps with this dealer are.",
  },
  portal_registered: {
    text: "Register the dealer in the dealer portal.",
  },
  marketing_presented: {
    text: "Once the dealer says yes to the program, turn on marketing support. If they need more before they order, schedule a meeting to present our marketing tools.",
  },
};

export function stepGuide(stepKey: string): StepGuide | null {
  return GUIDE[stepKey] ?? null;
}
