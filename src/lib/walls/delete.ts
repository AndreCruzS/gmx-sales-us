// Display Walls — a project deleted for good.
//
// Archiving puts a project away; deleting takes it out, with its documents,
// comments and history. A module admin does it by typing the project's code,
// and the database checks the code again (wall_delete).

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The code was typed: case and the spaces around it do not count. */
export function deleteTyped(typed: string, code: string): boolean {
  return typed.trim().toUpperCase() === code.toUpperCase();
}

/** What goes with the project, said before it goes. */
export function deleteWarning(held: { documents: number; comments: number }): string {
  const parts = [
    held.documents > 0 ? plural(held.documents, "document") : null,
    held.comments > 0 ? plural(held.comments, "comment") : null,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return "Its whole history goes with it, and cannot be brought back.";
  return `Its ${parts.join(", ")} and whole history go with it, and cannot be brought back.`;
}
