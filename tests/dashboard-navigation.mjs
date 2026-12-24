import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { test } from "node:test";
import { currentDestination, sections } from "../app/(app)/dashboard/navigation.ts";

test("navigation covers every static dashboard page once", async () => {
  const files = await readdir("app/(app)/dashboard", { recursive: true });
  const pages = files.map(file => file.replaceAll("\\", "/"))
    .filter(file => !file.includes("[") && /(^|\/)page\.tsx$/.test(file))
    .map(file => ("/dashboard/" + file).replace(/\/page\.tsx$/, ""));
  const links = sections.flatMap(section => section.links.map(link => link.href));
  assert.deepEqual(links.sort(), pages.sort());
  for (const href of links) assert.equal(currentDestination(href)?.link.href, href);
});

test("nested pages identify their parent without matching unrelated paths", () => {
  assert.equal(currentDestination("/dashboard/journal/123/edit")?.link.href, "/dashboard/journal");
  assert.equal(currentDestination("/dashboard/invoices/123/print")?.link.href, "/dashboard/invoices");
  assert.equal(currentDestination("/dashboard/journal-other"), undefined);
});
