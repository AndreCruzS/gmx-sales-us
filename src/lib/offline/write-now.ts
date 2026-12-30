import type { EntityType } from "@/lib/domain/schemas";
import { getOfflineLayer } from "./index";

/**
 * Puts a row in the outbox and tries to send it; resolves once it was tried.
 * With no signal it stays on the device and goes later. An update carries the
 * version it was read at (D61).
 */
export async function writeNow(
  entityType: EntityType,
  payload: Record<string, unknown> & { id: string },
  baseVersion: string | null = null,
): Promise<void> {
  const { sync } = getOfflineLayer();
  await sync.enqueue({
    clientId: payload.id,
    entityType,
    op: baseVersion === null ? "create" : "update",
    payload,
    baseVersion,
    blobRef: null,
  });
  await sync.drain().catch(() => undefined);
}
