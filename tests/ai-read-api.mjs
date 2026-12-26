import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local", quiet: true });
const databaseUrl = new URL(process.env.DATABASE_URL);
const databaseName = `hesaba_test_${randomBytes(8).toString("hex")}`;
const testDatabaseUrl = new URL(databaseUrl); testDatabaseUrl.pathname = `/${databaseName}`;
const admin = new pg.Client({ connectionString: databaseUrl.toString() });
const id = () => `c${randomUUID().replaceAll("-", "")}`;

async function availablePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
}

await admin.connect();
let server, created = false, stderr = "";
try {
  await admin.query(`CREATE DATABASE "${databaseName}"`); created = true;
  const port = await availablePort(), base = `http://localhost:${port}`;
  const env = { ...process.env, DATABASE_URL: testDatabaseUrl.toString(), BETTER_AUTH_URL: base, BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), NODE_ENV: "production" };
  const migration = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, encoding: "utf8", windowsHide: true });
  assert.equal(migration.status, 0, migration.stderr || migration.stdout);
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", String(port)], { env, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  server.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-8000); });
  for (let i = 0; i < 80; i += 1) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${stderr}`);
    try { if ((await fetch(`${base}/api/auth/get-session`)).ok) break; } catch { /* server starting */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (i === 79) throw new Error(stderr);
  }

  const endpoint = `${base}/api/ai/read`;
  assert.equal((await fetch(endpoint, { method: "POST" })).status, 403);
  const signup = await fetch(`${base}/api/auth/sign-up/email`, { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ name: "AI read test", email: `${randomUUID()}@example.invalid`, password: randomUUID() }) });
  assert.equal(signup.status, 200, await signup.clone().text());
  const userId = (await signup.json()).user.id;
  const headers = { cookie: signup.headers.getSetCookie().map((value) => value.split(";")[0]).join("; "), origin: base, "content-type": "application/json" };
  const database = new pg.Client({ connectionString: testDatabaseUrl.toString() }); await database.connect();
  const organizationId = id(), fiscalYearId = id(), foreignOrganizationId = id(), foreignYearId = id();
  await database.query('INSERT INTO "Organization" (id,name,slug,"updatedAt") VALUES ($1,$1,$1,now()),($2,$2,$2,now())', [organizationId, foreignOrganizationId]);
  await database.query('INSERT INTO "Membership" (id,"userId","organizationId",role,"updatedAt") VALUES ($1,$2,$3,\'VIEWER\',now())', [id(), userId, organizationId]);
  await database.query('INSERT INTO "FiscalYear" (id,"organizationId",name,"startDate","endDate","updatedAt") VALUES ($1,$2,\'سال مجاز\',\'2026-01-01\',\'2026-12-31\',now()),($3,$4,\'سال غیرمجاز\',\'2026-01-01\',\'2026-12-31\',now())', [fiscalYearId, organizationId, foreignYearId, foreignOrganizationId]);
  const call = (body, requestHeaders = headers) => fetch(endpoint, { method: "POST", headers: requestHeaders, body: JSON.stringify(body) });
  assert.equal((await call({ tool: "unknown" })).status, 400);
  assert.equal((await call({ tool: "financial_summary", fiscalYearId: "invalid" })).status, 400);
  const years = await call({ tool: "list_fiscal_years" }); assert.equal(years.status, 200, await years.clone().text());
  assert.deepEqual((await years.json()).result.years.map((year) => year.id), [fiscalYearId]);
  const ranking = await call({tool:"party_ranking",purpose:"RECEIVABLE",fiscalYearId});
  assert.equal(ranking.status,200);
  assert.equal((await ranking.json()).result.total,"0");
  assert.equal((await call({tool:"party_ranking",purpose:"PAYABLE",fiscalYearId:foreignYearId})).status,404);
  assert.equal((await call({tool:"financial_summary",fiscalYearId,period:"invalid"})).status,400);
  const summary = await call({ tool: "financial_summary", fiscalYearId }); assert.equal(summary.status, 200, await summary.clone().text());
  assert.equal((await summary.json()).result.profit, "0");
  assert.equal((await call({ tool: "trial_balance", fiscalYearId: foreignYearId })).status, 404);
  assert.equal((await call({ tool: "list_fiscal_years" }, { ...headers, origin: "http://invalid.example" })).status, 403);
  await database.end();
  console.log("AI read tools API checks passed.");
} finally {
  if (server && server.exitCode === null) server.kill();
  if (created) await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  await admin.end();
}
