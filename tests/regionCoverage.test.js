import assert from "node:assert/strict";
import test from "node:test";
import { addCoverageRegion, getUncoveredRegions } from "../src/services/regionCoverage.js";

test("getUncoveredRegions excludes previously generated pixels exactly", () => {
  const region = { x: 0, y: 0, width: 10, height: 10 };
  const coverage = [{ x: 2, y: 2, width: 6, height: 6 }];

  assert.deepEqual(getUncoveredRegions(region, coverage), [
    { x: 0, y: 0, width: 10, height: 2 },
    { x: 0, y: 8, width: 10, height: 2 },
    { x: 0, y: 2, width: 2, height: 6 },
    { x: 8, y: 2, width: 2, height: 6 },
  ]);
});

test("addCoverageRegion merges adjacent generated regions", () => {
  const coverage = [{ x: 0, y: 0, width: 5, height: 5 }];

  addCoverageRegion(coverage, { x: 5, y: 0, width: 5, height: 5 });

  assert.deepEqual(coverage, [{ x: 0, y: 0, width: 10, height: 5 }]);
});
