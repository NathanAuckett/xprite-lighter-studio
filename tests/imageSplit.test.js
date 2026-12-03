import assert from "node:assert/strict";
import test from "node:test";
import {
  getImageSplitRegions,
  getSplitTileFileName,
} from "../src/services/imageSplit.js";

test("getImageSplitRegions covers uneven image dimensions without gaps or overlaps", () => {
  const width = 5;
  const height = 3;
  const regions = getImageSplitRegions(width, height, 2, 3);

  assert.deepEqual(
    regions.map(({ x, y, width: tileWidth, height: tileHeight }) => [
      x,
      y,
      tileWidth,
      tileHeight,
    ]),
    [
      [0, 0, 1, 1],
      [1, 0, 2, 1],
      [3, 0, 2, 1],
      [0, 1, 1, 2],
      [1, 1, 2, 2],
      [3, 1, 2, 2],
    ],
  );
  assert.equal(
    regions.reduce((total, region) => total + region.width * region.height, 0),
    width * height,
  );
});

test("getImageSplitRegions rejects invalid grids and empty tiles", () => {
  assert.throws(() => getImageSplitRegions(5, 3, 0, 2), RangeError);
  assert.throws(() => getImageSplitRegions(5, 3, 2, 6), RangeError);
  assert.throws(() => getImageSplitRegions(5, 3, 1.5, 2), RangeError);
});

test("getSplitTileFileName uses five-digit, one-based ordering", () => {
  assert.equal(getSplitTileFileName(0), "00001.png");
  assert.equal(getSplitTileFileName(1), "00002.png");
  assert.equal(getSplitTileFileName(9), "00010.png");
  assert.throws(() => getSplitTileFileName(-1), RangeError);
});
