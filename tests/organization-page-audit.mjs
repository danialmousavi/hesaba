import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

async function pages(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => entry.isDirectory() ? pages(path.join(dir, entry.name)) : entry.name === "page.tsx" ? [path.join(dir, entry.name)] : []))).flat();
}

const files = await pages("app/(app)/dashboard");
assert.ok(files.length >= 18);
for (const file of files) {
  const source = await readFile(file, "utf8");
  if (file === path.join("app/(app)/dashboard/profile/page.tsx")) {
    // The profile is session-scoped, with organization access checked by the layout.
    assert.match(await readFile("app/(app)/dashboard/layout.tsx", "utf8"), /readOrganizationPage\(/);
    assert.doesNotMatch(source, /prisma|fetch\(/);
    const api = await readFile("app/api/profile/route.ts", "utf8");
    assert.match(api, /auth\.api\.getSession\(/);
    assert.match(api, /if \(!session\).*status: 401/);
    assert.doesNotMatch(api, /prisma/);
  } else {
    assert.match(source, /readOrganizationPage\(/, file);
  }
  assert.doesNotMatch(source, /prisma\.membership\.find(?:First|Unique)/, file);
}
console.log(`Organization page source audit passed: ${files.length} pages.`);
