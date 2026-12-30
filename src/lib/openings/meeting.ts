/** "Walk the yard", ["Maria Lopez", "Pedro"] → "Walk the yard, with Maria Lopez and Pedro". Names already said are not repeated. */
export function withPeople(action: string, names: readonly string[]): string {
  const said = action.toLowerCase();
  const who = [...new Set(names.map((n) => n.trim()).filter(Boolean))].filter((n) => !said.includes(n.toLowerCase()));
  if (who.length === 0) return action;
  const list = who.length === 1 ? who[0] : `${who.slice(0, -1).join(", ")} and ${who.at(-1)}`;
  return `${action.replace(/[.\s]+$/, "")}, with ${list}`;
}
