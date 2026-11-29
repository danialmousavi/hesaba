import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local", quiet: true });
const databaseUrl = new URL(process.env.DATABASE_URL);
const databaseName = `hesaba_test_${randomBytes(8).toString("hex")}`;
const testDatabaseUrl = new URL(databaseUrl); testDatabaseUrl.pathname = `/${databaseName}`;
const admin = new pg.Client({ connectionString: databaseUrl.toString() });

async function availablePort() {
  const probe = createTcpServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
}

await admin.connect();
let appServer, ollamaServer, created = false, stderr = "";
try {
  await admin.query(`CREATE DATABASE "${databaseName}"`); created = true;
  const ollamaPort = await availablePort();
  ollamaServer = createServer((request, response) => {
    assert.equal(request.url, "/api/tags");
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ models: [{ name: "qwen3.5:4b" }] }));
  });
  await new Promise((resolve, reject) => ollamaServer.listen(ollamaPort, "127.0.0.1", (error) => error ? reject(error) : resolve()));

  const appPort = await availablePort();
  const base = `http://localhost:${appPort}`;
  const env = {
    ...process.env,
    DATABASE_URL: testDatabaseUrl.toString(),
    BETTER_AUTH_URL: base,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    OLLAMA_BASE_URL: `http://127.0.0.1:${ollamaPort}`,
    OLLAMA_MODEL: "qwen3.5:4b",
    NODE_ENV: "production",
  };
  const migration = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, encoding: "utf8", windowsHide: true });
  assert.equal(migration.status, 0, migration.stderr || migration.stdout);
  appServer = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", String(appPort)], { env, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  appServer.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-8000); });
  let ready = false;
  for (let i = 0; i < 80 && !ready; i += 1) {
    if (appServer.exitCode !== null) throw new Error(`Server exited: ${stderr}`);
    try { ready = (await fetch(`${base}/api/auth/get-session`)).ok; } catch { /* starting */ }
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, stderr);

  const statusUrl = `${base}/api/ai/status`;
  assert.equal((await fetch(statusUrl)).status, 401);
  const signUp = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ name: "Ollama test", email: `${randomUUID()}@example.invalid`, password: randomUUID() }),
  });
  assert.equal(signUp.status, 200, await signUp.clone().text());
  const cookie = signUp.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  const headers = { cookie, origin: base };
  const readyStatus = await fetch(statusUrl, { headers });
  assert.equal(readyStatus.status, 200, await readyStatus.clone().text());
  assert.deepEqual(await readyStatus.json(), { available: true, model: "qwen3.5:4b" });
  assert.match(readyStatus.headers.get("cache-control") ?? "", /private.*no-store/);

  await new Promise((resolve, reject) => ollamaServer.close((error) => error ? reject(error) : resolve()));
  ollamaServer = undefined;
  const unavailableStatus = await fetch(statusUrl, { headers });
  assert.equal(unavailableStatus.status, 503, await unavailableStatus.clone().text());
  assert.deepEqual(await unavailableStatus.json(), { available: false, code: "UNAVAILABLE", model: "qwen3.5:4b", error: "ارتباط با سرویس محلی Ollama برقرار نشد." });
  console.log("Ollama status API checks passed.");
} finally {
  if (appServer && appServer.exitCode === null) appServer.kill();
  if (ollamaServer?.listening) await new Promise((resolve) => ollamaServer.close(resolve));
  if (created) await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  await admin.end();
}
