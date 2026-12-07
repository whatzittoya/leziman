/**
 * Creates, lists or revokes MCP bearer tokens.
 *   npx tsx worker/mcp-token.ts create <username> <token name>   # prints the token once
 *   npx tsx worker/mcp-token.ts list
 *   npx tsx worker/mcp-token.ts revoke <token id>
 */
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { createDb } from "./common";

const { db, pool } = createDb();
const [cmd, a, ...rest] = process.argv.slice(2);

async function main() {
  if (cmd === "create" && a && rest.length) {
    const user = await db.query.users.findFirst({ where: eq(s.users.username, a) });
    if (!user) throw new Error(`No user ${a}`);
    const token = `lez_${randomBytes(24).toString("base64url")}`;
    await db.insert(s.apiTokens).values({
      userId: user.id,
      name: rest.join(" "),
      tokenHash: createHash("sha256").update(token).digest("hex"),
    });
    console.log(`Token for ${user.username} (${user.role}), shown once:\n${token}`);
  } else if (cmd === "list") {
    const rows = await db
      .select({ id: s.apiTokens.id, name: s.apiTokens.name, user: s.users.username, lastUsedAt: s.apiTokens.lastUsedAt, revokedAt: s.apiTokens.revokedAt })
      .from(s.apiTokens)
      .innerJoin(s.users, eq(s.users.id, s.apiTokens.userId));
    console.table(rows);
  } else if (cmd === "revoke" && a) {
    await db.update(s.apiTokens).set({ revokedAt: new Date() }).where(eq(s.apiTokens.id, a));
    console.log("Revoked");
  } else {
    console.log("Usage: create <username> <name> | list | revoke <id>");
    process.exitCode = 1;
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
