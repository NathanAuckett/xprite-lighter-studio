import assert from "node:assert/strict";
import test from "node:test";
import {
  applyBackgroundKey,
  detectBackgroundColor,
} from "../src/services/backgroundKeying.js";

test("background detection selects the most common opaque perimeter color", () => {
  const sprite = {
    width: 3,
    height: 3,
    data: new Uint8ClampedArray([
      12, 34, 56, 255, 12, 34, 56, 255, 9, 8, 7, 255,
      1, 2, 3, 255, 12, 34, 56, 255, 1, 2, 3, 255,
      12, 34, 56, 255, 12, 34, 56, 0, 9, 8, 7, 255,
    ]),
  };

  assert.equal(detectBackgroundColor(sprite), "#0c2238");
});

test("background keying makes exact RGB matches transparent without mutating input", () => {
  const sprite = {
    width: 2,
    height: 1,
    data: new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 31, 255]),
  };

  const keyed = applyBackgroundKey(sprite, { hide: true, color: "#0a141e" });

  assert.notEqual(keyed, sprite);
  assert.deepEqual([...keyed.data], [10, 20, 30, 0, 10, 20, 31, 255]);
  assert.deepEqual([...sprite.data], [10, 20, 30, 255, 10, 20, 31, 255]);
});

test("background keying is a no-op while hiding is disabled", () => {
  const sprite = { width: 1, height: 1, data: new Uint8ClampedArray([1, 2, 3, 255]) };
  assert.equal(applyBackgroundKey(sprite, { hide: false, color: "#010203" }), sprite);
  assert.equal(detectBackgroundColor({ width: 1, height: 1, data: new Uint8ClampedArray([1, 2, 3, 0]) }), null);
});
