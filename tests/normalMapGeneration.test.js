import assert from "node:assert/strict";
import test from "node:test";
import { createNormalMapGeneration } from "../src/services/normalMapGeneration.js";

function createGenerationService({ panX = 0, panY = 0 } = {}) {
  const state = {
    sprite: { width: 1000, height: 800 },
    zoom: 1,
    panX,
    panY,
    viewMode: "normal",
  };
  const els = {
    viewportContainer: {
      getBoundingClientRect: () => ({ width: 400, height: 300 }),
    },
  };
  return createNormalMapGeneration({ state, els }).getVisibleSpriteRegion;
}

test("visible ROI is clipped to the viewport and includes its generation halo", () => {
  const getVisibleSpriteRegion = createGenerationService();

  assert.deepEqual(getVisibleSpriteRegion(), {
    x: 252,
    y: 202,
    width: 496,
    height: 396,
  });
});

test("visible ROI falls back to a bounded region when the sprite is off-screen", () => {
  const getVisibleSpriteRegion = createGenerationService({ panX: 5000, panY: 5000 });

  assert.deepEqual(getVisibleSpriteRegion(), {
    x: 0,
    y: 0,
    width: 560,
    height: 560,
  });
});

test("visible ROI can be limited to a maximum generation dimension", () => {
  const getVisibleSpriteRegion = createGenerationService();

  assert.deepEqual(getVisibleSpriteRegion(48, 200), {
    x: 400,
    y: 300,
    width: 200,
    height: 200,
  });
});
