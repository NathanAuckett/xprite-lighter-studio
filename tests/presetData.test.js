import assert from "node:assert/strict";
import test from "node:test";
import { getPresetData, validatePresetData } from "../src/services/presetData.js";

const state = {
  options: {
    preset: "object",
    shapeStrength: 50,
    normalStrength: 50,
    smoothing: 1,
    facets: 25,
    paintedLightAngle: 135,
    paintedLightInfluence: 60,
    mergeOutlines: true,
    invertY: false,
  },
  relight: {
    enabled: false,
    angle: 135,
    height: 40,
    brightness: 400,
    ambient: 30,
  },
  overlayOpacity: 0.5,
};

test("preset data round-trips the supported settings", () => {
  const data = getPresetData(state);
  assert.deepEqual(validatePresetData(data), {
    options: state.options,
    relight: state.relight,
    overlayOpacity: 50,
  });
});

test("preset validation rejects out-of-range and off-step values", () => {
  const invalidRange = getPresetData(state);
  invalidRange.options.shapeStrength = 101;
  assert.throws(() => validatePresetData(invalidRange), /shapeStrength must be between/);

  const invalidStep = getPresetData(state);
  invalidStep.relight.brightness = 405;
  assert.throws(() => validatePresetData(invalidStep), /relight\.brightness must be between/);
});

test("preset validation rejects unknown formats and presets", () => {
  assert.throws(() => validatePresetData({ format: "other", version: 1 }), /Unsupported preset/);

  const unknownPreset = getPresetData(state);
  unknownPreset.options.preset = "unknown";
  assert.throws(() => validatePresetData(unknownPreset), /Unknown surface preset/);
});
