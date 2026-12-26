import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

async function routes(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => entry.isDirectory() ? routes(path.join(dir, entry.name)) : entry.name === "route.ts" ? [path.join(dir, entry.name)] : []));
  return files.flat();
}

// These POSTs ask questions or prepare proposals. Their database reads run in helpers.
const assistantReads = new Map([
  ["app/api/ai/chat/route.ts", ["ai-read-tools", ["runAiReadTool"]]],
  ["app/api/ai/read/route.ts", ["ai-read-tools", ["runAiReadTool"]]],
  ["app/api/ai/draft/route.ts", ["ai-draft", ["aiDraftContext", "aiMasterDataDraftContext", "validateAiDraft", "validateAiMasterDataDraft"]]],
  ["app/api/ai/workflows/route.ts", ["assistant-workflows", ["assistantWorkflow"]]],
]);
let reads = 0, writes = 0;
for (const file of await routes("app/api")) {
  const normalized = file.replaceAll("\\", "/");
  if (normalized.startsWith("app/api/auth/") || normalized === "app/api/organizations/active/route.ts") continue;
  const source = await readFile(file, "utf8");
  const functions = [...source.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g)];
  assert.ok(functions.length, `No audited handler found: ${file}`);
  for (let index = 0; index < functions.length; index++) {
    const match = functions[index], method = match[1];
    const body = source.slice(match.index, functions[index + 1]?.index ?? source.length);
    const delegated = assistantReads.get(normalized);
    if (delegated && method === "POST") {
      const [module, helpers] = delegated;
      const tools = await readFile("lib/" + module + ".ts", "utf8");
      assert.match(body, /organizationContext\(request/, file);
      assert.doesNotMatch(source, /\bprisma\b/, file);
      assert.doesNotMatch(tools, /\.(create|update|delete|upsert)(Many)?\(|\$executeRaw/, file);
      for (const helper of helpers) {
        assert.ok(body.includes(helper + "(context"), helper);
        const implementation = tools.split("export async function " + helper + "(")[1]?.split("export ")[0];
        assert.match(implementation, /\$transaction\(async \(tx\) => \{\s*await guardOrganizationRead\(tx, context\)/, helper);
      }
      reads++;
    } else if (method === "GET" && ["app/api/profile/route.ts", "app/api/ai/status/route.ts"].includes(normalized)) {
      assert.match(body, /auth\.api\.getSession\(/, file);
      assert.match(body, /if \(!session\) return/, file);
      assert.doesNotMatch(source, /\bprisma\b/, file);
    } else if (normalized.startsWith("app/api/organization/members/") && source.includes("function lockActiveAdmin(")) {
      if (method === "POST") {
        assert.match(body, /request\.headers\.get\("x-expected-organization-id"\) !== context\.organizationId/, file);
        assert.match(body, /!context\.experimental && await tx\.membership\.findFirst/, file);
      }
      assert.match(body, /!activeOrganizationTestEnabled\(\) && !request\.headers\.has\("x-expected-organization-id"\)/,file);
      assert.match(source, /request\.headers\.get\("x-expected-organization-id"\) !== context\.organizationId/,file);
      assert.match(body, /await lockActiveAdmin\(tx, \w+, request\)/, file);
      assert.match(source, /x-expected-organization-id/, file);
      assert.match(source, /role !== "ADMIN"/, file);
      if (method === "GET") reads++; else writes++;
    } else if (method === "GET" || normalized.endsWith("/closing-preview/route.ts")) {
      if (normalized.includes("/csv/route.ts")) assert.match(body, /reportCsv\(/, file);
      else assert.match(body, /guardOrganizationRead\(tx,\s*\w+\)/, `${method} ${file}`);
      reads++;
    } else {
      assert.match(body, /guardOrganizationWrite\(tx,\s*\w+,\s*request,/, `${method} ${file}`);
      writes++;
    }
  }
}
assert.ok(reads > 20 && writes > 10);
console.log(`Organization API source audit passed: ${reads} reads, ${writes} writes.`);
