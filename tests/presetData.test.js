import assert from "node:assert/strict";
import test from "node:test";
import { getPresetData, validatePresetData } from "../src/services/presetData.js";
import { DEFAULT_BACKGROUND } from "../src/stores/studioState.js";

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
    radius: 32,
    color: "#ffffff",
  },
  background: { ...DEFAULT_BACKGROUND },
  overlayOpacity: 0.5,
};

test("preset data round-trips the supported settings", () => {
  const data = getPresetData(state);
  assert.deepEqual(validatePresetData(data), {
    options: state.options,
    relight: state.relight,
    background: state.background,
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

  const invalidRadius = getPresetData(state);
  invalidRadius.relight.radius = 257;
  assert.throws(() => validatePresetData(invalidRadius), /relight\.radius must be between/);

  const invalidColor = getPresetData(state);
  invalidColor.relight.color = "not-a-color";
  assert.throws(() => validatePresetData(invalidColor), /relight\.color must be a six-digit hex color/);

  const invalidBackgroundColor = getPresetData(state);
  invalidBackgroundColor.background.color = "not-a-color";
  assert.throws(
    () => validatePresetData(invalidBackgroundColor),
    /background\.color must be a six-digit hex color/
  );
});

test("older presets default new relight settings and preserve the original falloff", () => {
  const data = getPresetData(state);
  delete data.relight.radius;
  delete data.relight.color;
  data.relight.delightEnabled = true;
  data.relight.delightAngle = -45;
  data.relight.delightInfluence = 100;
  assert.deepEqual(validatePresetData(data).relight, state.relight);
  delete data.background;
  assert.deepEqual(validatePresetData(data).background, DEFAULT_BACKGROUND);
});

test("legacy brightness and ambient values are normalized to the library limits", () => {
  const data = getPresetData(state);
  data.relight.brightness = 1000;
  data.relight.ambient = 255;

  const validated = validatePresetData(data);
  assert.equal(validated.relight.brightness, 500);
  assert.equal(validated.relight.ambient, 100);
});

test("light height can use the full supported renderer range", () => {
  const data = getPresetData(state);
  data.relight.height = 0;
  assert.equal(validatePresetData(data).relight.height, 0);

  data.relight.height = 601;
  assert.throws(() => validatePresetData(data), /relight\.height must be between/);
});

test("preset validation rejects unknown formats and presets", () => {
  assert.throws(() => validatePresetData({ format: "other", version: 1 }), /Unsupported preset/);

  const unknownPreset = getPresetData(state);
  unknownPreset.options.preset = "unknown";
  assert.throws(() => validatePresetData(unknownPreset), /Unknown surface preset/);
});
