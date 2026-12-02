import assert from "node:assert/strict";
import test from "node:test";
import { extractSubImage, resizePixelBuffer } from "../src/services/imageBuffers.js";

test("extractSubImage copies the requested RGBA rectangle", () => {
  const source = {
    width: 3,
    height: 2,
    data: new Uint8ClampedArray(Array.from({ length: 24 }, (_, index) => index)),
  };

  const result = extractSubImage(source, { x: 1, y: 0, width: 2, height: 2 });

  assert.equal(result.width, 2);
  assert.equal(result.height, 2);
  assert.deepEqual(
    Array.from(result.data),
    [4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 18, 19, 20, 21, 22, 23],
  );
});

test("resizePixelBuffer uses nearest-neighbor samples and preserves alpha", () => {
  const source = {
    width: 4,
    height: 2,
    data: new Uint8ClampedArray(Array.from({ length: 32 }, (_, index) => index)),
  };

  const result = resizePixelBuffer(source, 2);

  assert.equal(result.width, 2);
  assert.equal(result.height, 1);
  assert.deepEqual(Array.from(result.data), [0, 1, 2, 3, 8, 9, 10, 11]);
});
