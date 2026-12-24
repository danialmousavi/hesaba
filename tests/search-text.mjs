import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesSearch } from "../app/(app)/dashboard/search-text.ts";

test("menu search accepts Persian and Arabic spelling variations", () => {
  assert.ok(matchesSearch("تأمین‌کنندگان", "تامين كننده"));
  assert.ok(matchesSearch("ثبت درآمد", "درامد ثبت"));
  assert.ok(matchesSearch("گزارش فروش", "گزارش  فروش "));
  assert.equal(matchesSearch("فاکتور فروش", "خرید"), false);
});

test("normalizes Persian, Arabic and Latin digits", () => {
  assert.ok(matchesSearch("سال ۱۴۰۵", "١٤05"));
});
