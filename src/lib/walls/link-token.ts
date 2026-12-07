// A link's token — SERVER ONLY (node:crypto).
//
// The server makes 32 random bytes, puts them in the link it e-mails, and
// keeps only their SHA-256. Whoever reads the database learns nothing that
// opens a link; whoever holds the e-mail holds the link.

import { createHash, randomBytes } from "node:crypto";

/** 32 bytes from the system's secure source, as they go in a path (43 characters of base64url). */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What the database keeps of a token: its sha-256, in hex. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
