import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { withChrome } from "./chrome-session.mjs";

export async function checkDesktop({ base, credentials, invoiceId, entryId }) {
  const chromePath = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
  await withChrome({ chromePath, base }, async ({ call, evaluate, until, socket }) => {
    const issues = new Set();
    socket.addEventListener("message", event => {
      const { method, params } = JSON.parse(event.data);
      if (method === "Runtime.exceptionThrown") issues.add(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === "Network.responseReceived") {
        const { status, url } = params.response;
        if (status >= 400 && url.startsWith(base + "/")) issues.add(status + " " + new URL(url).pathname);
      }
    });
    await call("Runtime.enable");
    await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
    const has = text => until("document.body?.innerText.includes(" + JSON.stringify(text) + ")", "Missing " + text);
    async function visit(path, expected = path) {
      await call("Page.navigate", { url: base + path });
      await until("location.pathname === " + JSON.stringify(expected) + " && document.readyState === 'complete' && document.body.innerText.trim().length > 10", path);
      await sleep(350);
      const error = await evaluate("document.body.innerText.match(/Application error|This page could not be found|خطایی رخ داد|Internal Server Error/)?.[0]");
      if (error) issues.add(path + " " + error);
      const extra = await evaluate("document.documentElement.scrollWidth - innerWidth");
      if (extra > 1) issues.add(path + " overflow " + extra);
    }
    await visit("/", "/sign-up");
    await visit("/sign-in");
    await has("به حسابا خوش آمدید");
    for (const key of ["email", "password"]) {
      await evaluate(`(() => {
        const input = document.querySelector("input[name=${key}]");
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(credentials[key])});
        input.dispatchEvent(new Event("input", { bubbles: true }));
      })()`);
    }
    await evaluate("document.querySelector('input[name=password]').form.requestSubmit()");
    await has("راهنمای ارائه");
    await visit("/select-organization");
    for (const path of ["/design-system", "/design-system/navigation", "/design-system/dashboard"]) {
      // Component previews must stay private in production.
      assert.equal((await fetch(base + path)).status, 404, path);
    }
    await visit("/onboarding", "/dashboard");
    const pages = ["", "/accounts", "/fiscal-years", "/products", "/parties", "/transactions", "/organization",
      "/supplier-payments", "/journal", "/receipts", "/purchase-invoices", "/profile", "/invoices",
      "/reports/trial-balance", "/reports/sales", "/reports/profit-loss", "/reports/party-balances", "/reports/general-ledger",
      "/journal/" + entryId + "/edit", "/invoices/" + invoiceId + "/print", "/assistant"];
    for (const path of pages) await visit("/dashboard" + path);
    console.log("Desktop pages checked:", pages.length, "dashboard routes and 4 other routes, 3 development previews blocked", [...issues]);
    async function click(title) {
      const selector = "Array.from(document.querySelectorAll('button:enabled')).find(b => b.innerText.trim() === " + JSON.stringify(title) + ")" +
        " || Array.from(document.querySelectorAll('button:enabled')).find(b => b.innerText.includes(" + JSON.stringify(title) + "))";
      await until("!!(" + selector + ")", "Missing button " + title);
      await evaluate("(" + selector + ").click()");
      await sleep(150);
    }
    await has("نمونهٔ ارائه");
    await click("تحلیل مالی");
    await click("ارسال");
    await has("۲۰۰٬۰۰۰٬۰۰۰");
    await click("ماه قبل چی؟");
    await has("۵۰٬۰۰۰٬۰۰۰");
    await click("با ماه قبل مقایسه کن");
    await has("۱۵۰٬۰۰۰٬۰۰۰ ریال افزایش");
    await click("بدهکاران و طلبکاران");
    await has("سهم این شخص از ماندهٔ طلبکاران");
    await click("فاکتور");
    await click("ارسال");
    await has("چند مورد پیدا شد");
    await click("علی محمدی");
    await click("امروز");
    await click("چاپگر اداری");
    await has("بررسی و پیش‌نمایش");
    assert.deepEqual([...issues], []);
  });
}
