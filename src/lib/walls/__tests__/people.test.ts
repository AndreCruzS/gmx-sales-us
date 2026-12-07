import { describe, expect, it } from "vitest";
import {
  canKeepPeople,
  emailProblem,
  inviteMessage,
  inviteResultLine,
  lastAdmin,
  roleLine,
  teamsLine,
  toggled,
  whoLine,
  type RosterPerson,
} from "../people";

const teams = [
  { id: "t-sales", name: "Sales" },
  { id: "t-design", name: "Design / Rendering" },
  { id: "t-install", name: "Installation" },
];

const now = new Date("2026-12-07T12:00:00Z");

const person = (over: Partial<RosterPerson>): RosterPerson => ({
  membership_id: "m1",
  full_name: "Kelcy Batista",
  email: "kelcy@maximowood.com",
  role: "wall",
  active: true,
  is_admin: false,
  team_ids: [],
  signed_in_at: null,
  you: false,
  ...over,
});

describe("an address to invite", () => {
  it("is taken as it is typed, spaces and capitals aside", () => {
    expect(emailProblem("kelcy@maximowood.com")).toBeNull();
    expect(emailProblem("  Kelcy@MaximoWood.com ")).toBeNull();
  });

  it("is asked for", () => {
    expect(emailProblem("")).toBe("Write the person's e-mail address");
    expect(emailProblem("   ")).toBe("Write the person's e-mail address");
  });

  it("is refused when it is not one", () => {
    expect(emailProblem("kelcy")).toBe("That is not an e-mail address");
    expect(emailProblem("kelcy@maximowood")).toBe("That is not an e-mail address");
    expect(emailProblem("kelcy @maximowood.com")).toBe("That is not an e-mail address");
    expect(emailProblem("a@b.com, c@d.com")).toBe("That is not an e-mail address");
  });
});

describe("somebody's teams", () => {
  it("are named in the order of the steps, whatever order they were picked in", () => {
    expect(teamsLine(["t-install", "t-sales"], teams)).toBe("Sales, Installation");
    expect(teamsLine(["t-design"], teams)).toBe("Design / Rendering");
  });

  it("say so when there are none, and leave out a team that no longer exists", () => {
    expect(teamsLine([], teams)).toBe("No team");
    expect(teamsLine(["t-gone"], teams)).toBe("No team");
  });

  it("are picked and dropped one at a time", () => {
    expect(toggled([], "t-sales")).toEqual(["t-sales"]);
    expect(toggled(["t-sales", "t-design"], "t-sales")).toEqual(["t-design"]);
  });
});

describe("what somebody is in the module", () => {
  it("is an admin, with the teams beside it", () => {
    expect(roleLine(person({ is_admin: true }), teams)).toBe("Admin");
    expect(roleLine(person({ is_admin: true, team_ids: ["t-design"] }), teams)).toBe("Admin · Design / Rendering");
  });

  it("is the teams, or none", () => {
    expect(roleLine(person({ team_ids: ["t-sales", "t-install"] }), teams)).toBe("Sales, Installation");
    expect(roleLine(person({}), teams)).toBe("No team");
  });
});

describe("the last admin", () => {
  const gabi = person({ membership_id: "m-gabi", is_admin: true });
  const alex = person({ membership_id: "m-alex", is_admin: true });
  const kelcy = person({ membership_id: "m-kelcy" });

  it("is the only admin of the module: the key stays with her", () => {
    expect(lastAdmin([gabi, kelcy], gabi)).toBe(true);
  });

  it("is not, while another admin is there", () => {
    expect(lastAdmin([gabi, alex, kelcy], gabi)).toBe(false);
  });

  it("is never somebody who is not an admin", () => {
    expect(lastAdmin([gabi, kelcy], kelcy)).toBe(false);
  });

  it("does not count an admin who left", () => {
    expect(lastAdmin([gabi, { ...alex, active: false }], gabi)).toBe(true);
  });
});

describe("the line under somebody's name", () => {
  it("says when they last signed in, or that they have not yet", () => {
    expect(whoLine(person({ signed_in_at: "2026-12-06T15:00:00Z" }), now)).toBe("kelcy@maximowood.com · signed in 6 Dec");
    expect(whoLine(person({}), now)).toBe("kelcy@maximowood.com · has not signed in yet");
  });

  it("says what else they are in Maximo Channel, when they are more than a wall-only person", () => {
    expect(whoLine(person({ role: "rep", signed_in_at: "2026-12-06T15:00:00Z" }), now)).toBe(
      "kelcy@maximowood.com · signed in 6 Dec · rep in Maximo Channel",
    );
    expect(whoLine(person({ role: "admin", signed_in_at: "2026-12-06T15:00:00Z" }), now)).toBe(
      "kelcy@maximowood.com · signed in 6 Dec · admin in Maximo Channel",
    );
  });
});

describe("what the admin is told after inviting", () => {
  it("says somebody with a login is in at once", () => {
    expect(inviteResultLine("added", "tj@gmxgroup.com")).toBe("tj@gmxgroup.com is in Display Walls now.");
  });

  it("says somebody with no login has to sign in first", () => {
    expect(inviteResultLine("invited", "kelly@example.com")).toBe(
      "kelly@example.com is invited, and is in the first time they sign in with Google. Nothing was e-mailed: send them the words below.",
    );
  });
});

describe("the words to send", () => {
  it("say where to go, how to sign in and with which address", () => {
    expect(inviteMessage("kelly@example.com", "https://sales.gmxgroup.com")).toBe(
      "You were added to Display Walls on Maximo Channel.\n" +
        "Open https://sales.gmxgroup.com and choose “Continue with Google”, signing in as kelly@example.com.",
    );
  });
});

describe("who keeps the people", () => {
  const access = { member: true, admin: false, wallOnly: true, membershipId: "m1", teamIds: [] };

  it("is an admin of the module", () => {
    expect(canKeepPeople({ ...access, admin: true }, "wall")).toBe(true);
  });

  it("or an admin of Maximo Channel, who reads the module without being on its list", () => {
    expect(canKeepPeople({ ...access, wallOnly: false }, "admin")).toBe(true);
  });

  it("and nobody else", () => {
    expect(canKeepPeople(access, "wall")).toBe(false);
    expect(canKeepPeople({ ...access, wallOnly: false }, "rep")).toBe(false);
    expect(canKeepPeople({ ...access, wallOnly: false }, "manager")).toBe(false);
    expect(canKeepPeople({ ...access, member: false, wallOnly: false }, "admin")).toBe(false);
    expect(canKeepPeople(access, null)).toBe(false);
  });
});
