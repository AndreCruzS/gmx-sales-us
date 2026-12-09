import { describe, expect, it } from "vitest";
import type { WallAccess, WallPerson, WallStep, WallStepDef } from "../types";
import {
  accessOnWall,
  changesSentence,
  confirmLines,
  mineStep,
  owedGiven,
  peopleLabel,
  startSentence,
  turnAudience,
  turnSentence,
  withChange,
  withIds,
} from "../with";

const access = (over: Partial<WallAccess> = {}): WallAccess => ({
  member: true,
  admin: false,
  wallOnly: false,
  membershipId: "m-me",
  teamIds: [],
  ...over,
});

const step = (no: number, people: { id: string; told: boolean }[] = [], over: Partial<WallStep> = {}): WallStep => ({
  step_no: no,
  status: "pending",
  people,
  started_at: null,
  finished_at: null,
  finished_by: null,
  skip_reason: null,
  due_date: null,
  ...over,
});

const def = (no: number, team = `team-${no}`): WallStepDef => ({
  step_no: no,
  key: `s${no}`,
  name: `Step ${no}`,
  team_id: team,
  sla_days: 14,
});

const person = (id: string, name: string | null): WallPerson => ({
  membership_id: id,
  full_name: name,
  role: "wall",
  active: true,
  is_member: true,
  is_admin: false,
  team_ids: [],
});

const PEOPLE = [person("m-alex", "Alex Mattos"), person("m-gabi", "Gabriela Traya"), person("m-me", "Kelcy Design")];

describe("accessOnWall", () => {
  it("notes the steps of this project the person is with", () => {
    const steps = [step(1, [{ id: "m-me", told: true }]), step(2), step(3, [{ id: "m-alex", told: false }, { id: "m-me", told: false }])];
    expect(accessOnWall(access(), steps).stepNos).toEqual([1, 3]);
  });
  it("is nothing for somebody who is with none, or who is not signed in as a member", () => {
    expect(accessOnWall(access(), [step(1, [{ id: "m-alex", told: true }])]).stepNos).toEqual([]);
    expect(accessOnWall(access({ membershipId: null }), [step(1, [{ id: "m-me", told: true }])]).stepNos).toEqual([]);
  });
  it("keeps the rest of who the person is", () => {
    const a = accessOnWall(access({ admin: true, teamIds: ["team-4"] }), []);
    expect([a.admin, a.teamIds]).toEqual([true, ["team-4"]]);
  });
});

describe("mineStep — may this person work this step?", () => {
  it("an admin, always", () => expect(mineStep(access({ admin: true }), def(3))).toBe(true));
  it("the step's team", () => expect(mineStep(access({ teamIds: ["team-3"] }), def(3))).toBe(true));
  it("somebody with the step on this project", () => {
    expect(mineStep(access({ stepNos: [3] }), def(3))).toBe(true);
  });
  it("not somebody with another step, though the two share a team name elsewhere", () => {
    expect(mineStep(access({ stepNos: [1] }), def(3, "team-1b"))).toBe(false);
  });
  it("not somebody on another team", () => expect(mineStep(access({ teamIds: ["team-5"] }), def(3))).toBe(false));
  it("nobody outside the module, admin or not", () => {
    expect(mineStep(access({ member: false, admin: true }), def(3))).toBe(false);
  });
});

describe("peopleLabel — who a step is with, in the room a list has", () => {
  it("is empty for nobody", () => expect(peopleLabel([], PEOPLE)).toBe(""));
  it("is the name for one", () => expect(peopleLabel(["m-alex"], PEOPLE)).toBe("Alex Mattos"));
  it("is the first name and how many more", () => {
    expect(peopleLabel(["m-alex", "m-gabi"], PEOPLE)).toBe("Alex Mattos +1");
    expect(peopleLabel(["m-gabi", "m-alex", "m-me"], PEOPLE)).toBe("Gabriela Traya +2");
  });
});

describe("withChange — what a new list does to the one that stands", () => {
  it("says who joins and who leaves, in the order given", () => {
    expect(withChange(["a", "b"], ["b", "c", "d"])).toEqual({ added: ["c", "d"], removed: ["a"] });
  });
  it("is nothing for the same people in another order, or said twice", () => {
    expect(withChange(["a", "b"], ["b", "a", "a"])).toEqual({ added: [], removed: [] });
  });
});

describe("withIds", () => {
  it("is the ids of whoever is with the step", () => {
    expect(withIds(step(2, [{ id: "a", told: true }, { id: "b", told: false }]))).toEqual(["a", "b"]);
  });
});

describe("owedGiven — who is still owed the e-mail that says the step is theirs", () => {
  const s = step(2, [{ id: "m-alex", told: true }, { id: "m-gabi", told: false }, { id: "m-me", told: false }]);
  it("is whoever is with it and was not told, never the person asking", () => {
    expect(owedGiven(s, "m-me")).toEqual(["m-gabi"]);
  });
  it("is nobody once everybody was told", () => {
    expect(owedGiven(step(2, [{ id: "m-alex", told: true }]), "m-me")).toEqual([]);
  });
});

describe("confirmLines — what the confirmation says before anything is saved", () => {
  const s = step(2, [{ id: "m-alex", told: true }, { id: "m-gabi", told: false }]);
  it("names who will be told: the newcomers, and whoever was with it and never told", () => {
    expect(confirmLines(s, ["m-alex", "m-gabi", "m-me2"], "m-me", [...PEOPLE, person("m-me2", "Deon Deford")])).toEqual({
      told: ["Gabriela Traya", "Deon Deford"],
      already: ["Alex Mattos"],
      off: [],
    });
  });
  it("does not tell the person who is confirming", () => {
    expect(confirmLines(s, ["m-alex", "m-me"], "m-me", PEOPLE)).toEqual({
      told: [],
      already: ["Alex Mattos"],
      off: ["Gabriela Traya"],
    });
  });
  it("names who is taken off, who is told nothing", () => {
    expect(confirmLines(s, [], "m-me", PEOPLE)).toEqual({ told: [], already: [], off: ["Alex Mattos", "Gabriela Traya"] });
  });
});

describe("turnAudience — who is told when a step starts", () => {
  const onTeam = (id: string, name: string, teams: string[], over: Partial<WallPerson> = {}): WallPerson => ({
    ...person(id, name),
    team_ids: teams,
    ...over,
  });
  const crowd = [
    onTeam("m-alex", "Alex Mattos", ["team-7"]),
    onTeam("m-gabi", "Gabriela Traya", ["team-6"]),
    onTeam("m-me", "Kelcy Design", ["team-7"]),
    onTeam("m-gone", "Left Long Ago", ["team-7"], { active: false }),
    onTeam("m-out", "Not In The Module", ["team-7"], { is_member: false }),
  ];
  it("is whoever is with the step, never the person whose act started it", () => {
    const s = step(7, [{ id: "m-gabi", told: true }, { id: "m-me", told: true }]);
    expect(turnAudience(s, def(7), crowd, "m-me")).toEqual({ ids: ["m-gabi"], team: false });
  });
  it("is the step's team when nobody is on it: active people of the module, not the asker", () => {
    expect(turnAudience(step(7), def(7), crowd, "m-me")).toEqual({ ids: ["m-alex"], team: true });
  });
  it("is nobody when the step is with the asker alone", () => {
    expect(turnAudience(step(7, [{ id: "m-me", told: true }]), def(7), crowd, "m-me")).toEqual({ ids: [], team: false });
  });
});

describe("turnSentence — what the page says BEFORE the click that starts the next step", () => {
  const WHAT = "7 · Production";
  it("names who is told by e-mail", () => {
    expect(turnSentence(WHAT, { ids: ["m-alex", "m-gabi"], team: false }, PEOPLE)).toBe(
      "7 · Production starts, and Alex Mattos and Gabriela Traya are told by e-mail.",
    );
    expect(turnSentence(WHAT, { ids: ["m-alex"], team: false }, PEOPLE)).toBe(
      "7 · Production starts, and Alex Mattos is told by e-mail.",
    );
  });
  it("says it is the team when nobody is on the step", () => {
    expect(turnSentence(WHAT, { ids: ["m-alex"], team: true }, PEOPLE)).toBe(
      "7 · Production starts, and Alex Mattos is told by e-mail (its team: nobody is on the step yet).",
    );
  });
  it("says plainly when nobody is told", () => {
    expect(turnSentence(WHAT, { ids: [], team: true }, PEOPLE)).toBe(
      "7 · Production starts. Nobody is on it yet, so nobody is told.",
    );
    expect(turnSentence(WHAT, { ids: [], team: false }, PEOPLE)).toBe("7 · Production starts. It is with you.");
  });
  it("says only that it starts when another e-mail already tells its people", () => {
    expect(turnSentence(WHAT, { ids: ["m-alex"], team: false }, PEOPLE, true)).toBe("7 · Production starts.");
  });
});

describe("startSentence — what the page says before an admin starts a step out of turn", () => {
  it("names who is told", () => {
    expect(startSentence({ ids: ["m-alex", "m-gabi"], team: false }, PEOPLE)).toBe(
      "Starting it now tells Alex Mattos and Gabriela Traya by e-mail.",
    );
    expect(startSentence({ ids: ["m-alex"], team: true }, PEOPLE)).toBe(
      "Starting it now tells Alex Mattos by e-mail (its team: nobody is on the step yet).",
    );
  });
  it("is nothing when nobody would be told", () => {
    expect(startSentence({ ids: [], team: true }, PEOPLE)).toBeNull();
  });
});

describe("changesSentence — what the page says before the dealer's request is recorded", () => {
  const WHAT = "2 · Design & Rendering";
  it("names who gets the dealer's words by e-mail", () => {
    expect(changesSentence(WHAT, { ids: ["m-alex", "m-gabi"], team: false }, PEOPLE)).toBe(
      "2 · Design & Rendering opens again, and Alex Mattos and Gabriela Traya are sent the dealer's words by e-mail.",
    );
    expect(changesSentence(WHAT, { ids: ["m-alex"], team: true }, PEOPLE)).toBe(
      "2 · Design & Rendering opens again, and Alex Mattos is sent the dealer's words by e-mail (its team: nobody is on the step yet).",
    );
  });
  it("says plainly when nobody is told", () => {
    expect(changesSentence(WHAT, { ids: [], team: true }, PEOPLE)).toBe(
      "2 · Design & Rendering opens again. Nobody is on it yet, so nobody is told.",
    );
    expect(changesSentence(WHAT, { ids: [], team: false }, PEOPLE)).toBe(
      "2 · Design & Rendering opens again. It is with you.",
    );
  });
});
