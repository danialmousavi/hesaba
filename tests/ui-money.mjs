import assert from "node:assert/strict";
import { test } from "node:test";
import { displayMoney, moneyDigits } from "../components/ui/money.ts";

test("money strings round-trip without numeric coercion", () => {
  for (const raw of ["", "0", "999", "1234", "900719925474099312345"]) {
    assert.equal(moneyDigits(displayMoney(raw)), raw);
  }
  assert.equal(displayMoney("1234567"), "۱٬۲۳۴٬۵۶۷");
});

test("supports mixed digit scripts and rejects unsupported amounts", () => {
  assert.equal(moneyDigits("۰۰۱,٢۳۴٬567"), "1234567");
  for (const text of ["-100", "۲٫۵", "3.5", "1e6", "۳ میلیون"]) {
    assert.equal(moneyDigits(text), null);
  }
});
