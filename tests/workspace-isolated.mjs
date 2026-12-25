import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { config } from "dotenv";
import pg from "pg";

import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

config({ path: ".env.local", quiet: true });
const databaseUrl = new URL(process.env.DATABASE_URL);
const name = `hesaba_test_${randomBytes(8).toString("hex")}`;
const testUrl = new URL(databaseUrl); testUrl.pathname = `/${name}`;
const admin = new pg.Client({ connectionString: databaseUrl.toString() });
await admin.connect();
let server, created = false, stderr = "";
try {
  await admin.query(`CREATE DATABASE "${name}"`); created = true;
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  const base = `http://localhost:${port}`;
  const env = { ...process.env, DATABASE_URL: testUrl.toString(), BETTER_AUTH_URL: base, BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), NODE_ENV: "production", HESABA_ACTIVE_ORGANIZATION_TEST_ONLY: "0" };
  const migration = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, encoding: "utf8", windowsHide: true });
  assert.equal(migration.status, 0, migration.stderr || migration.stdout);
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", String(port)], { env, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  server.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-8000); });
  let ready = false;
  for (let i = 0; i < 80 && !ready; i++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${stderr}`);
    try { ready = (await fetch(`${base}/api/auth/get-session`)).ok; } catch { /* starting */ }
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, stderr);

  await testWorkflow(process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", base);
} finally {
  if (server && server.exitCode === null) { server.kill(); await new Promise(resolve => server.once("exit", resolve)); }
  if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.end();
}

async function testWorkflow(chromePath, base) {
  const root = await realpath(tmpdir());
  const profile = await mkdtemp(path.join(root, "hesaba-workspace-"));
  const resolved = await realpath(profile);
  if (path.dirname(resolved).toLowerCase() !== root.toLowerCase() || !path.basename(resolved).startsWith("hesaba-workspace-")) throw new Error("Unsafe browser profile path");
  const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--disable-extensions", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${resolved}`, "about:blank"], { windowsHide: true, stdio: ["ignore", "ignore", "ignore"] });
  let socket;
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      if (chrome.exitCode !== null) throw new Error("Chrome exited before startup");
      try { port = Number((await readFile(path.join(resolved, "DevToolsActivePort"), "utf8")).split("\n")[0]); } catch { /* starting */ }
      if (!port) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(port, "Chrome DevTools did not start");
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
    let sequence = 0;
    const pending = new Map();
    socket.addEventListener("message", (event) => {
      const data = JSON.parse(event.data);
      if (!data.id || !pending.has(data.id)) return;
      const { resolve, reject } = pending.get(data.id); pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message)); else resolve(data.result);
    });
    function call(method, params = {}) { return new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); }); }
    async function evaluate(expression) {
      const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    }
    async function until(expression, message) {
      for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await new Promise((resolve) => setTimeout(resolve, 100)); }
      throw new Error(message + " " + await evaluate("location.pathname + document.body.innerText.slice(0,350)"));
    }


    const input = async (selector, text) => {
      await evaluate(`document.querySelector('${selector}').focus()`);
      await call("Input.insertText", { text });
    };
    const click = selector => evaluate(`(() => {
      const target = document.querySelector('${selector}');
      target.focus();
      target.click();
    })()`);
    const match = text => `[...document.querySelectorAll('[cmdk-item]')].find(item => item.textContent.includes('${text}'))`;
    async function quick(text) {
      await click('button[aria-label="ثبت سریع"]');
      await until("!!" + match(text), "quick action missing");
      await evaluate(match(text) + ".click()");
    }
    const size = width => call("Emulation.setDeviceMetricsOverride", { width, height: 850, deviceScaleFactor: 1, mobile: false });
    await size(375);
    await call("Page.navigate", { url: base + "/sign-up" });
    await until("!!document.querySelector('#password')", "registration");
    await new Promise(resolve => setTimeout(resolve, 750));
    const email = randomUUID() + "@example.com", password = randomUUID();
    await input("#name", "Demo");
    await input("#email", email);
    await input("#password", password);
    await click('button[aria-label="نمایش رمز عبور"]');
    await until("document.querySelector('#password').type === 'text'", "password visibility");
    await click('button[type="submit"]');
    await until("!!document.querySelector('#slug')", "onboarding");
    await input("#name", "Demo store");
    await click('form button[type="button"]');
    await until("document.querySelector('#slug').value.length >= 3", "slug");
    await click('button[type="submit"]');
    await until("location.pathname === '/dashboard' && !!document.querySelector('header')", "dashboard");
    await until("document.body.innerText.includes('ایجاد اولین سال مالی')", "getting started");
    assert.ok(await evaluate("document.body.scrollWidth <= innerWidth"));
    console.log("Registration and onboarding passed");
    await size(1366);
    await click('button[aria-label="خروج از حساب"]');
    await until("location.pathname === '/sign-in' && !!document.querySelector('#password')", "login");
    await input("#email", email);
    await input("#password", password);
    await click('button[type="submit"]');
    await until("location.pathname === '/dashboard' && !!document.querySelector('header')", "login redirect");
    async function post(url, data, method = "POST") {
      const {status,body} = await evaluate(`fetch('${url}',{method:'${method}',headers:{'content-type':'application/json'},body:JSON.stringify(${JSON.stringify(data)})}).then(async r=>({status:r.status,body:await r.json()}))`);
      assert.ok(status >= 200 && status < 300, url + " " + status);
      return body;
    }
    const year = String(new Date().getFullYear());
    await post("/api/fiscal-years", { name: year, startDate: year + "-01-01", endDate: year + "-12-31" });
    await post("/api/products", { name: "Demo product", code: "demo-12", type: "GOODS", unit: "عدد", salePrice: "1000", purchasePrice: "600" });
    const {party: customer} = await post("/api/parties", { name: "سارا احمدی", isCustomer: true, isSupplier: false });
    const {account: receivable} = await post("/api/ledger-accounts", { name: "دریافتنی سارا", code: "1101", type: "ASSET" });
    await post("/api/parties/" + customer.id + "/accounts", { purpose: "RECEIVABLE", accountId: receivable.id }, "PUT");
    await post("/api/ledger-accounts", { name: "درآمد فروش کالا", code: "4001", type: "REVENUE" });
    await post("/api/ledger-accounts", { name: "مالیات فروش", code: "2101", type: "LIABILITY" });
    const choose = selector => evaluate(`(() => {
      const field = document.querySelector('${selector}');
      field.selectedIndex = 1;
      field.dispatchEvent(new Event('change', { bubbles:true }));
    })()`);
    const button = text => "[...document.querySelectorAll('button')].find(b => b.offsetWidth && b.textContent.trim() === '" + text + "')";
    async function press(text) {
      await until("!!" + button(text), text);
      await evaluate(button(text) + ".click()");
    }
    await post("/api/ledger-accounts", { name: "صندوق فروشگاه", code: "1001", type: "ASSET" });
    await post("/api/ledger-accounts", { name: "هزینه حمل", code: "6101", type: "EXPENSE" });
    const txRows = "document.querySelectorAll('[data-transaction-id]')";
    const txList = (suffix = "") => evaluate("fetch('/api/transactions" + suffix + "').then(r=>r.json())");
    async function addOperation(action, text, amount) {
      await quick(action === "INCOME" ? "ثبت درآمد" : "ثبت هزینه");
      await until("!!document.querySelector('[data-operation=" + action + "][aria-pressed=true]')","quick " + action);
      await input("#transaction-amount",amount);
      await click("#transaction-date");
      await until("!!document.querySelector('.rmdp-today span')", "transaction calendar");
      await click(".rmdp-today span");
      await input('[role="dialog"] input[name="description"]',text);
      await choose('select[name="category"]');
      await choose('select[name="settlement"]');
      await press("ذخیره پیش‌نویس");
      await until("!document.querySelector('[role=dialog]') && document.body.innerText.includes('" + text + "')", "save " + action);
    }
    await addOperation("EXPENSE","حمل سفارش","۱۲۳۴۵");
    const [old] = (await txList()).transactions;
    await click('button[aria-label="ویرایش پیش‌نویس"]');
    await until("document.querySelector('#transaction-amount')?.value === '۱۲٬۳۴۵'", "amount edit");
    await evaluate("document.querySelector('#transaction-amount').select()");
    await call("Input.insertText", {text:"۱۰۰۰۰"});
    await press("ذخیره تغییرات");
    await until(txRows + "[0]?.innerText.includes('۱۰٬۰۰۰')", "edit expense");
    assert.equal(await evaluate(`fetch('/api/transactions/${old.id}/post',{method:'POST',headers:{'x-expected-updated-at':'${old.updatedAt}'}}).then(r=>r.status)`),409);
    const stale = {type:old.type,date:old.date.slice(0,10),amount:old.amount,description:old.description,
      paymentMethod:old.paymentMethod,categoryAccountId:old.categoryAccountId,settlementAccountId:old.settlementAccountId};
    for (const method of ["PATCH","DELETE"]) {
      const options = {method,headers:{"x-expected-updated-at":old.updatedAt,"content-type":"application/json"},
        ...(method === "PATCH" ? {body:JSON.stringify(stale)} : {})};
      assert.equal(await evaluate(`fetch('/api/transactions/${old.id}',${JSON.stringify(options)}).then(r=>r.status)`),409);
    }
    await addOperation("INCOME","درآمد نمونه","۳۵۰۰۰");
    await until(txRows + ".length === 2", "both drafts");
    assert.deepEqual((await txList("?pageSize=1")).totals,{ INCOME:"35000", EXPENSE:"10000" });
    assert.equal((await txList("/posted")).total,0);
    await snapshot("transactions");
    await size(375);
    await input("#transaction-search","حمل");
    await until(txRows + ".length === 1 && " + txRows + "[0]?.innerText.includes('حمل سفارش')", "filter expense");
    assert.ok(await evaluate("document.body.scrollWidth <= innerWidth"));
    await press("پیش‌نمایش و ثبت نهایی");
    await until("!!document.querySelector('[role=dialog] dl')","expense preview");
    assert.ok(await evaluate("document.querySelector('[role=dialog] dt').textContent.includes('هزینه حمل')"));
    await snapshot("tx-review");
    await press("تأیید و ثبت نهایی");
    await until(txRows + "[0]?.innerText.includes('مشاهده سند شماره')", "posted expense");
    await press("پیش‌نویس");
    await until(txRows + "[0]?.innerText.includes('درآمد نمونه')","income draft");
    await press("پیش‌نمایش و ثبت نهایی");
    await until("document.querySelector('[role=dialog] dt')?.textContent.includes('صندوق فروشگاه')","income debit");
    await press("تأیید و ثبت نهایی");
    await until(txRows + ".length === 2 && document.body.innerText.includes('۲۵٬۰۰۰')","net posted");
    await snapshot("tx-mobile");
    await size(1366);
    await addOperation("EXPENSE","حذف آزمایشی","۸۰۰");
    await click('button[aria-label="حذف پیش‌نویس"]');
    await press("تأیید حذف");
    await until("!document.querySelector('[role=dialog]') && document.body.innerText.includes('تراکنشی پیدا نشد')","delete draft");
    console.log("Income and expense checks passed");
    await quick("فاکتور فروش");
    await until("document.activeElement.id === 'invoice-form-heading'", "invoice focus");
    async function fillInvoice(price) {
      await choose("#invoice-party");
      await click("#invoice-date");
      await until("!!document.querySelector('.rmdp-today span')", "calendar");
      await click(".rmdp-today span");
      await choose("fieldset select[aria-label]");
      await until("document.querySelector('#unitPrice-0')?.value === '" + price + "'", "price");
    }
    await fillInvoice("۱٬۰۰۰");
    await press("ذخیره پیش‌نویس");
    await press("ویرایش پیش‌نویس");
    await until("document.querySelector('#unitPrice-0')?.value === '۱٬۰۰۰'", "sales edit");
    await input("#discountAmount-0","۵۰");
    await input("#taxAmount-0","۹۵");
    await press("ذخیره پیش‌نویس");
    await until("document.querySelector('[data-invoice-id]')?.innerText.includes('۱٬۰۴۵')", "updated sale");
    async function snapshot(name) {
      if (!process.env.SALES_CAPTURE) return;
      await new Promise(resolve => setTimeout(resolve,300));
      const {data} = await call("Page.captureScreenshot",{format:"png"});
      await (await import("node:fs/promises")).writeFile(".next/sales-" + name + ".png",Buffer.from(data,"base64"));
    }
    await snapshot("list");
    await press("مشاهده اقلام و مبالغ");
    await until("document.querySelector('[role=dialog]')?.innerText.includes('۹۵۰')","net sales");
    await snapshot("details");
    await press("بررسی سند فروش");
    await until("!!document.querySelector('#sales-revenue')","revenue");
    await choose("#sales-revenue");
    assert.ok(await evaluate(button("تأیید و صدور فاکتور") + ".disabled"));
    await choose("#sales-tax");
    await snapshot("issue");
    await press("اقلام و مبالغ");
    await press("سند و صدور");
    await until("!" + button("تأیید و صدور فاکتور") + ".disabled","retained accounts");
    await press("انصراف");
    await size(375);
    await snapshot("mobile");
    assert.ok(await evaluate("document.body.scrollWidth <= innerWidth"));
    await press("پیش‌نمایش و صدور");
    await until("!!document.querySelector('#sales-revenue')","mobile issue");
    await choose("#sales-revenue");
    await choose("#sales-tax");
    await snapshot("mobileissue");
    await press("اقلام و مبالغ");
    await snapshot("mobileitems");
    await press("سند و صدور");
    assert.ok(await evaluate("document.querySelector('[role=dialog]').scrollWidth <= innerWidth"));
    await press("تأیید و صدور فاکتور");
    await until("document.querySelector('[data-invoice-id]')?.innerText.includes('مشاهده سند اصلی')","issued sale");
    await size(1366);
    await quick("مشتری جدید");
    await until("document.activeElement.id === 'parties-name'", "customer focus");
    const submitPanel = () => click('[role="dialog"] button[type="submit"]');
    const closed = () => until("!document.querySelector('[role=dialog]')", "panel close");
    const visibleRows = "[...document.querySelectorAll('tbody tr')].filter(row => row.getClientRects().length)";
    const rowMatches = text => `${visibleRows}.some(row => row.textContent.includes('${text}'))`;
    await input("#parties-name", "آزمایشی");
    await click('input[name="isCustomer"]');
    await submitPanel();
    await until("!!document.querySelector('[role=dialog] [role=alert]')", "missing role validation");
    await click('input[name="isCustomer"]');
    await click('input[name="isSupplier"]');
    await submitPanel();
    await closed();
    await until(rowMatches("آزمایشی") + " && document.querySelector('tbody').textContent.includes('تأمین‌کننده')", "dual role");
    const groups = "[...document.querySelectorAll('main [role=group] button')].filter(b => b.offsetWidth && b.querySelector('strong'))";
    await until(`Array.from(${groups}, b => b.querySelector('strong')?.textContent).join(',') === '۲,۲,۱'`, "organization role counts");
    await evaluate(groups + "[2].click()");
    await until(visibleRows + ".length === 1 && " + rowMatches("آزمایشی"), "supplier filter");
    await click('button[aria-label="نمای کارتی"]');
    await until("!!document.querySelector('main li button[aria-label^=ویرایش]')", "contact cards");
    await click('button[aria-label="نمای فهرست"]');
    await evaluate(groups + "[0].click()");
    await until(visibleRows + ".length === 2", "restore parties");
    await click('button[aria-label="ویرایش آزمایشی"]');
    await until("!!document.querySelector('[role=dialog] input[name=phone]')", "party edit");
    await input('input[name="phone"]', "09121111111");
    await submitPanel();
    await closed();
    await until(rowMatches("09121111111"), "party update");
    await click('button[aria-label="حساب‌های آزمایشی"]');
    await until("!!document.querySelector('[role=dialog] h4')", "party accounts");
    await click('[role="dialog"] button[aria-label="بستن"]');
    await closed();
    await quick("کالا یا خدمت");
    await until("document.activeElement.id === 'products-name'", "product focus");
    await input("#products-name", "طراحی");
    await input('input[name="unit"]', "ساعت");
    await input('input[name="code"]', "UI-009");
    await evaluate("const selectType = document.querySelector('select[name=type]'); selectType.value='SERVICE'; selectType.dispatchEvent(new Event('change',{bubbles:true}))");
    await input("#sale-price", "۱۲۳۴۵۶۷");
    await until("document.querySelector('input[name=salePrice]').value === '1234567'", "raw price");
    await submitPanel();
    await closed();
    await until(rowMatches("۱٬۲۳۴٬۵۶۷"), "formatted price");
    await click('button[aria-label="ویرایش طراحی"]');
    await until("document.querySelector('#sale-price')?.value === '۱٬۲۳۴٬۵۶۷'", "price edit");
    await input("#purchase-price", "۰");
    await submitPanel();
    await closed();
    await until(`${visibleRows}.find(row => row.textContent.includes('UI-009'))?.cells[3].querySelector('bdi')?.textContent === '۰'`, "purchase price");
    await click('button[aria-label="غیرفعال کردن طراحی"]');
    await until("!!document.querySelector('[role=dialog] button[data-variant=danger]')", "status confirmation");
    await click('[role="dialog"] button[data-variant="danger"]');
    await closed();
    await until("!!document.querySelector('button[aria-label=\"فعال کردن طراحی\"]')", "inactive service");
    await size(375);
    await input("#products-search", "UI-009");
    await until(rowMatches("UI-009") + " && " + visibleRows + ".length === 1", "mobile search");
    assert.ok(await evaluate("document.body.scrollWidth <= innerWidth"));
    await click('button[aria-label="پاک کردن جست‌وجو"]');
    await until(visibleRows + ".length === 2", "reset search");
    await size(1366);
    console.log("Parties and products passed");
    await call("Input.dispatchKeyEvent", { type: "keyDown", modifiers: 2, key: "k", code: "KeyK", windowsVirtualKeyCode: 75 });
    await until("!!document.querySelector('[cmdk-input]')", "Ctrl K");
    await input("[cmdk-input]", "demo-12");
    await until("!!" + match("Demo product"), "product match");
    await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await until("document.querySelector('#products-search')?.value === 'demo-12'", "filtered products");
    await click('button[aria-label="جست‌وجوی سراسری"]');
    await until("!!document.querySelector('[cmdk-input]')", "search button");
    await input("[cmdk-input]", "سارا");
    await until("!!" + match("سارا احمدی"), "party match");
    await evaluate(match("سارا احمدی") + ".click()");
    await until("document.querySelector('#parties-search')?.value === 'سارا احمدی'", "filtered parties");
    await size(375);
    await click('button[aria-label="جست‌وجوی سراسری"]');
    await until("!!document.querySelector('[cmdk-input]')", "mobile search");
    await input("[cmdk-input]", "تراز ازمايشي");
    await until("!!" + match("تراز آزمایشی"), "Persian spelling");
    await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await until("document.activeElement.getAttribute('aria-label') === 'جست‌وجوی سراسری'", "restore focus");
    console.log("Login, quick actions and global search passed");
    await size(1366);
    const {party} = await post("/api/parties", { name: "فروشنده نمونه", isSupplier: true, isCustomer: false });
    const {account} = await post("/api/ledger-accounts", { name: "پرداختنی نمونه", code: "2001", type: "LIABILITY" });
    await post("/api/ledger-accounts", { name: "هزینه خرید", code: "6001", type: "EXPENSE" });
    await post("/api/parties/" + party.id + "/accounts", { purpose: "PAYABLE", accountId: account.id }, "PUT");
    const guide = await post("/api/ai/chat", { message: "فاکتور خرید کالا از تأمین‌کننده ثبت کن" });
    assert.equal(guide.kind,"message");
    assert.equal(guide.navigation.href,"/dashboard/purchase-invoices");
    await quick("فاکتور خرید");
    await until("!!document.querySelector('#invoice-reference')", "purchase form");
    await fillInvoice("۶۰۰");
    await evaluate(`(() => {
      const field = document.querySelector('#invoice-party');
      field.value = '${party.id}';
      field.dispatchEvent(new Event('change', { bubbles:true }));
    })()`);
    await input("#taxAmount-0","۶۰");
    await until("!!document.querySelector('select[name=taxAccount]')","tax account");
    await choose("select[name=taxAccount]");
    await input("#invoice-reference","PUR-01");
    await choose("fieldset section:nth-child(2) label select");
    await size(375);
    assert.ok(await evaluate("document.body.scrollWidth <= innerWidth"));
    await press("ذخیره پیش‌نویس");
    await press("پیش‌نمایش و ثبت خرید");
    await until("document.body.innerText.includes('پرداختنی نمونه')", "payable preview");
    const purchases = () => evaluate("fetch('/api/purchase-invoices').then(r=>r.json()).then(data=>data.invoices)");
    const [draft] = await purchases();
    assert.equal(draft.journalEntry,null);
    assert.equal(draft.totals.total,"660");
    const attemptPost = id => evaluate(`fetch('/api/purchase-invoices/${draft.id}/post', { method:'POST', headers: {
      'x-expected-payable-id':'${id}'
    }}).then(r=>r.status)`);
    assert.equal(await attemptPost("stale"), 409);
    await press("تأیید و ثبت سند خرید");
    await until("document.body.innerText.includes('مشاهده سند شماره')", "purchase posted");
    const [issued] = await purchases();
    assert.equal(issued.status,"ISSUED");
    assert.ok(issued.journalEntry.id);
    assert.equal(await attemptPost(account.id), 409);
    console.log("Sales edit and purchase posting passed");
    async function startSettlement(action, id) {
      await size(1366);
      await quick(action);
      await until("!!document.querySelector('#settlement-party')","settlement form");
      await evaluate(`(() => {
        const party = document.querySelector('#settlement-party');
        party.value = '${id}';
        party.dispatchEvent(new Event('change',{bubbles:true}));
      })()`);
      await choose("#settlement-account");
      await click("#settlement-date");
      await until("!!document.querySelector('.rmdp-today span')","payment date");
      await click(".rmdp-today span");
    }
    await startSettlement("دریافت از مشتری",customer.id);
    await press("کل مانده");
    await until("document.body.innerText.includes('۱٬۰۴۵')","full invoice");
    await snapshot("receipt");
    await press("پیش‌نمایش دریافت");
    await until("document.body.innerText.includes('بستانکار · دریافتنی')","receipt preview");
    await press("تأیید و ثبت دریافت");
    await until("document.body.innerText.includes('دریافت ثبت شد')","receipt");
    const received = await evaluate("fetch('/api/receipts?search=سارا&method=CASH').then(r=>r.json())");
    assert.equal(received.sum,"1045");
    assert.equal(received.receipts[0].allocations[0].amount,"1045");
    await startSettlement("پرداخت به تأمین‌کننده",party.id);
    await input("#settlement-amount","۸۰۰");
    await size(375);
    await press("پیش‌نمایش پرداخت");
    await until("document.body.innerText.includes('بدهکار · پرداختنی')","payment preview");
    await snapshot("payment");
    // Lose the response only after the isolated server has committed the payment.
    await evaluate(`(() => {
      const original = window.fetch;
      window.fetch = async (url,options) => {
        const response = await original(url,options);
        if (String(url).endsWith('/api/supplier-payments') && options?.method === 'POST' && response.ok) {
          window.fetch = original;
          throw Error('Simulated network interruption');
        }
        return response;
      };
    })()`);
    await press("تأیید و ثبت پرداخت");
    await until("!!" + button("بررسی دوباره همین درخواست"),"uncertain payment");
    await call("Page.reload");
    await new Promise(resolve => setTimeout(resolve,750));
    await press("بررسی دوباره همین درخواست");
    await until("document.body.innerText.includes('پرداخت ثبت شد')","payment");
    await press("تخصیص به خرید");
    await until("document.querySelector('[role=dialog] select')?.options.length === 2","purchase choices");
    await choose("[role=dialog] select");
    await until("!!document.querySelector('#purchase-share')","allocation");
    await input("#purchase-share","۷۰۰");
    assert.ok(await evaluate(button("تأیید تخصیص") + ".disabled"));
    await press("حداکثر ۶۶۰ ریال");
    await snapshot("share");
    await press("تأیید تخصیص");
    await until("document.querySelector('[data-settlement]')?.innerText.includes('۱۴۰ ریال')","remaining payment");
    assert.ok(await evaluate("document.body.scrollWidth <= innerWidth"));
    const paid = await evaluate("fetch('/api/supplier-payments').then(r=>r.json())");
    assert.equal(paid.total,1);
    assert.equal(paid.sum,"800");
    assert.equal(paid.payments[0].purchases[0].amount,"660");
    console.log("Receipts, supplier payments and purchase allocations passed");
    async function reportPage(name, ready) {
      await call("Page.navigate",{url:base+"/dashboard/reports/"+name});
      await until("location.pathname.endsWith('/"+name+"') && !!document.body && ("+ready+")",name);
    }
    const fits = async () => assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"),"mobile report overflow");
    const has = text => "document.body.innerText.includes('" + text + "')";
    await reportPage("sales",has("۱۰۰٪ وصول شده"));
    await fits();
    await snapshot("sales-report");
    await click("#toggle-sales-filters");
    await choose("#sales-status");
    await press("نمایش گزارش");
    await until(has("فاکتوری با این شرایط پیدا نشد"),"unpaid filter");
    await reportPage("party-balances",has("سارا احمدی"));
    await evaluate("[...document.querySelectorAll('h3')].find(x=>x.textContent==='سارا احمدی').closest('li').querySelector('button').click()");
    await until(has("مانده تا پایان سال"),"invoice balances");
    await fits();
    await reportPage("trial-balance",has("تراز است"));
    await choose("#closing-filter");
    await until(has("تراز پیش از اختتامیه"),"before closing");
    await fits();
    await snapshot("trial");
    await evaluate(`(() => {
      const original = window.fetch;
      window.fetch = async (url,options) => {
        const response = await original(url,options);
        if(String(url).includes('/csv?')) {
          window.csvValid = response.ok && response.headers.get('content-type').includes('text/csv') &&
            new URL(url,location.origin).searchParams.get('beforeClosing')==='true' && (await response.clone().text()).length>10;
        }
        return response;
      };
      document.addEventListener("click", e => { if(e.target instanceof HTMLAnchorElement && e.target.download) e.preventDefault(); },true);
    })()`);
    await press("دانلود CSV");
    await until("window.csvValid","trial CSV");
    await reportPage("general-ledger",has("حساب را انتخاب کنید"));
    await new Promise(resolve=>setTimeout(resolve,500));
    await choose("#ledger-account");
    await until(has("جمع گردش و ماندهٔ پایان"),"ledger");
    await fits();
    await reportPage("profit-loss",has("خالص هزینه"));
    await fits();
    await size(1366);
    await until("document.querySelector('table')?.offsetWidth > 0","desktop report");
    await snapshot("profit");
    console.log("Five reports, mobile layout, filters and trial CSV passed");
  } finally {
    socket?.close();
    if (chrome.exitCode === null) { chrome.kill(); await new Promise((resolve) => { chrome.once("exit", resolve); setTimeout(resolve, 3000); }); }
    await rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}
