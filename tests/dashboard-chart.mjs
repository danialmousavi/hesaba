import { test } from "node:test";
import assert from "node:assert/strict";
import { chartScale } from "../app/(app)/dashboard/chart-scale.ts";

test("zero and negative months have a defined baseline", () => {
  assert.deepEqual(chartScale([]).bar(0n), { bottom: "0%", height: "0%" });
  assert.equal(chartScale([-100n]).baseline, 100);
  const scale = chartScale([-25n, 75n]);
  assert.equal(scale.baseline, 25);
  assert.deepEqual(scale.bar(-20n), { bottom: "5%", height: "20%" });
  assert.deepEqual(scale.bar(75n), { bottom: "25%", height: "75%" });
});

test("large values scale before conversion to number", () => {
  const scale = chartScale([10n ** 25n]);
  assert.equal(scale.bar(5n * 10n ** 24n).height, "50%");
});
