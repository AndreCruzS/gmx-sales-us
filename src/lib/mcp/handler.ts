import { createMcpHandler } from "mcp-handler";
import { SERVER_INSTRUCTIONS } from "./guide";
import { buildMcpServer } from "./server";

/** The agent's server, before the sign-in check the route puts in front of it. */
export const mcpHandler = createMcpHandler((server) => buildMcpServer(server), {
  instructions: SERVER_INSTRUCTIONS,
  serverInfo: { name: "gmx-sales", version: "1.0.0" },
  // Left alone the SDK promises to tell agents when the tools change. Nothing
  // here ever does, and an agent that believes it holds a call open until the
  // function's time limit cuts it, then opens the next one.
  capabilities: { tools: { listChanged: false } },
});
