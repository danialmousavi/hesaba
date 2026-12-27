import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, statSync, readdirSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { config } from "dotenv";
import pg from "pg";
import { setupDemo } from "./demo-data.mjs";

config({path:".env.local",quiet:true});
const desktop=process.argv.includes("--desktop");
const check=desktop || process.argv.includes("--check");
const host="127.0.0.1";
const name="hesaba_demo_"+randomBytes(8).toString("hex");
const credentials={email:"demo@example.invalid",password:randomBytes(10).toString("base64url")};
let admin, db, server, created=false, stopped=false;
const stop=()=>{stopped=true; if(server && server.exitCode===null && !server.signalCode) server.kill();};
process.on("SIGINT",stop);
process.on("SIGTERM",stop);
function needsBuild() {
  const marker = ".next/BUILD_ID";
  if (!existsSync(marker)) return true;
  const built = statSync(marker).mtimeMs;
  function changed(path) {
    const file = statSync(path);
    if (file.mtimeMs > built) return true;
    return file.isDirectory() && readdirSync(path).some(child => changed(path + "/" + child));
  }
  return ["app", "lib", "components", "prisma/schema.prisma", "package.json", "next.config.ts"]
    .some(path => existsSync(path) && changed(path));
}

async function run(){
  const source = process.env.DEMO_DATABASE_URL || process.env.DATABASE_URL;
  if (!source) throw new Error("نشانی PostgreSQL محلی را در DEMO_DATABASE_URL یا DATABASE_URL تنظیم کنید.");
  const url = new URL(source);
  if(!["localhost",host,"[::1]"].includes(url.hostname) || !["postgres:","postgresql:"].includes(url.protocol)) {
    throw new Error("برای دمو، DEMO_DATABASE_URL را روی یک PostgreSQL محلی تنظیم کنید.");
  }
  // Always connect to the maintenance database, never to the application's database.
  url.search="";
  url.pathname="/postgres";
  admin=new pg.Client({connectionString:url.href});
  await admin.connect();
  const probe=createServer();
  probe.listen(check ? 0 : 3100,host);
  await once(probe,"listening");
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const base="http://localhost:"+port;
  url.pathname="/"+name;
  const env={...process.env,DATABASE_URL:url.href,NODE_ENV:"production",BETTER_AUTH_URL:base,
    BETTER_AUTH_SECRET:randomBytes(32).toString("hex"),HESABA_ACTIVE_ORGANIZATION_TEST_ONLY:"0",HESABA_DEMO:name};
  const command=(file,args)=>{
    const result=spawnSync(process.execPath,[file,...args],{env,stdio:"inherit",windowsHide:true});
    if(result.status!==0) throw new Error("آماده‌سازی نسخهٔ ارائه انجام نشد.");
  };
  if(needsBuild()) command("node_modules/next/dist/bin/next",["build"]);
  if(stopped)return;
  await admin.query('CREATE DATABASE "'+name+'"');
  created=true;
  const migration=spawnSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy"],{env,encoding:"utf8",windowsHide:true});
  if(migration.status!==0)throw new Error(migration.stderr || "خطا در ساخت جداول دمو");
  if(stopped)return;
  db=new pg.Client({connectionString:url.href});
  await db.connect();
  if((await db.query("SELECT current_database() AS name")).rows[0].name!==name)throw new Error("پایگاه دمو تأیید نشد.");
  server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname",host,"--port",String(port)],{
    env,windowsHide:true,stdio:["ignore","ignore","pipe"],
  });
  let log="";
  server.stderr.on("data",chunk=>{log=(log+chunk).slice(-2000);});
  for(let i=0;i<80;i++){
    if(stopped)return;
    if(server.exitCode!==null)throw new Error(log);
    const ready=await fetch(base+"/api/auth/get-session",{signal:AbortSignal.timeout(2000)}).catch(()=>null);
    if(ready?.ok)break;
    if(i===79)throw new Error("سرور آماده نشد. "+log);
    await sleep(350);
  }
  const {status,posted,fixture}=await setupDemo(db,base,credentials,desktop);
  if (desktop) {
    const { checkDesktop } = await import("../tests/desktop.mjs");
    await checkDesktop({base, credentials, ...fixture});
  }
  console.log("✓ گزارش‌ها، تراز و مانده‌ها بررسی شدند. تعداد اسناد نهایی",posted);
  console.log(status.available ? "✓ Ollama · "+status.model : "⚠ "+status.error+" گزارش‌های مستقیم فعال‌اند.");
  if(check)return;
  console.log("\nحسابا · نسخهٔ موقت ارائه\n"+base+"/sign-in\nEmail: "+credentials.email+"\nPassword: "+credentials.password+"\n\nبرای پایان و حذف داده‌های همین دمو Ctrl+C را بزنید.");
  if(server.exitCode===null && !server.signalCode)await once(server,"exit");
  if(!stopped)throw new Error("سرور دمو متوقف شد. "+log);
}
try {
  await run();
} catch(error) {
  if(!stopped){
    console.error(error.code==="EADDRINUSE"?"پورت ۳۱۰۰ در حال استفاده است.":error.message);
    process.exitCode=1;
  }
} finally {
  if(server && server.exitCode===null && !server.signalCode) {
    const exit=once(server,"exit");
    server.kill();
    await exit;
  }
  await db?.end();
  if(created && /^hesaba_demo_[a-f0-9]{16}$/.test(name)) {
    await admin.query('DROP DATABASE "'+name+'" WITH (FORCE)');
    console.log("پایگاه موقت این اجرا پاک شد.");
  }
  await admin?.end();
}
