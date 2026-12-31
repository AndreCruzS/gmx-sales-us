import { describe, expect, it } from "vitest";
import { mcpHandler } from "../handler";

const V = "2026-07-28";

function call(method: string, params: Record<string, unknown> = {}) {
  return mcpHandler(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": V,
        "mcp-method": method,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 7,
        method,
        params: {
          ...params,
          _meta: {
            "io.modelcontextprotocol/protocolVersion": V,
            "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    }),
  );
}

/** The whole answer, or null when the connection is still open after `ms`. */
async function finished(res: Response, ms = 1500): Promise<string | null> {
  const reader = res.body!.getReader();
  const text = new TextDecoder();
  let out = "";
  const late = new Promise<"late">((r) => setTimeout(() => r("late"), ms));
  for (;;) {
    const step = await Promise.race([reader.read(), late]);
    if (step === "late") {
      await reader.cancel();
      return null;
    }
    if (step.done) return out;
    out += text.decode(step.value);
  }
}

describe("the agent's server", () => {
  it("does not promise to announce changes to its tools: it never does", async () => {
    const body = await finished(await call("server/discover"));
    expect(body).toContain('"tools"');
    expect(body).not.toContain('"listChanged":true');
  });

  // An agent that listens for changes held a function open until the 60 s limit
  // cut it, and came straight back: 1,986 timeouts in a week (2026-12-29).
  it("ends a listening call at once instead of holding it open", async () => {
    const res = await call("subscriptions/listen", {
      notifications: { toolsListChanged: true, promptsListChanged: true, resourcesListChanged: true },
    });
    expect(res.status).toBe(200);
    const body = await finished(res);
    expect(body).toContain("complete");
  });

  it("still lists its tools", async () => {
    const body = await finished(await call("tools/list"));
    for (const t of ["record_order", "check_step", "read_comments", "cancel_event"]) expect(body).toContain(`"${t}"`);
    expect(body).toContain('"find"');
  });
});
