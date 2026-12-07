/**
 * MCP server (Streamable HTTP, stateless) exposing read-only library tools.
 * Auth: `Authorization: Bearer <token>` from `api_tokens` (create one with `npx tsx worker/mcp-token.ts`).
 * The token's user decides visibility: restricted files only for admins.
 */
import { createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { runTool, toolSchemas, visibleFiles, type Viewer } from "@/lib/library/assistant";
import { presignDownload } from "@/lib/s3/core";

export const dynamic = "force-dynamic";

async function viewerFor(req: Request): Promise<Viewer | null> {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const hash = createHash("sha256").update(token).digest("hex");
  const [row] = await db
    .select({ id: s.apiTokens.id, userId: s.users.id, role: s.users.role })
    .from(s.apiTokens)
    .innerJoin(s.users, eq(s.users.id, s.apiTokens.userId))
    .where(and(eq(s.apiTokens.tokenHash, hash), isNull(s.apiTokens.revokedAt)));
  if (!row) return null;
  await db.update(s.apiTokens).set({ lastUsedAt: new Date() }).where(eq(s.apiTokens.id, row.id));
  return { userId: row.userId, isAdmin: row.role === "admin" };
}

function buildServer(viewer: Viewer) {
  const server = new McpServer({ name: "leziman-library", version: "1.0.0" });
  for (const [name, def] of Object.entries(toolSchemas)) {
    server.registerTool(
      name,
      { description: def.description, inputSchema: def.input, annotations: { readOnlyHint: true } },
      async (input: unknown) => {
        const r = await runTool(db, name, input, viewer);
        return { content: [{ type: "text" as const, text: r.text }], isError: r.isError };
      },
    );
  }
  server.registerTool(
    "get_download_link",
    {
      description: "A download link for a file, valid for 5 minutes.",
      inputSchema: { id: z.string().uuid().describe("File id from search_files") },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const [file] = await visibleFiles(db, [id], viewer);
      if (!file) return { content: [{ type: "text" as const, text: "File not found or not available to you." }], isError: true };
      const url = await presignDownload(file.s3Key, file.name, true);
      return { content: [{ type: "text" as const, text: JSON.stringify({ name: file.name, url, expiresInSeconds: 300 }) }] };
    },
  );
  return server;
}

async function handle(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) {
    return Response.json(
      { jsonrpc: "2.0", error: { code: -32001, message: "Missing or invalid bearer token" }, id: null },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
    );
  }
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  const server = buildServer(viewer);
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    void server.close();
  }
}

export { handle as GET, handle as POST, handle as DELETE };
