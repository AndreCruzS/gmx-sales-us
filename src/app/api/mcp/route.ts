import { withMcpAuth } from "mcp-handler";
import { verifyAgentToken } from "@/lib/mcp/context";
import { mcpHandler } from "@/lib/mcp/handler";
import { configuredOrigin } from "@/lib/mcp/metadata";
import { withRequestLog } from "@/lib/mcp/request-log";

export const maxDuration = 60;

// mcp-handler 2.x has no basePath: the handler serves whatever route mounts it,
// so this file's location is what makes the endpoint exactly /api/mcp.
const handler = withRequestLog(withMcpAuth(mcpHandler, verifyAgentToken, {
  required: true,
  resourceMetadataPath: "/.well-known/oauth-protected-resource/api/mcp",
  resourceUrl: configuredOrigin(),
}));

export { handler as GET, handler as POST, handler as DELETE };
