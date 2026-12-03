import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultNormalMapLightOptions,
  prepareNormalMapLighting,
  renderPreparedNormalMapLighting,
} from "@xprite/lighter";
import { renderPreparedNormalMapLightingWithRadius } from "../src/services/relightLighting.js";

function createBuffers(width, height) {
  const albedo = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  const normals = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  for (let i = 0; i < width * height; i++) {
    const at = i * 4;
    albedo.data.set([255, 255, 255, 255], at);
    normals.data.set([128, 128, 255, 255], at);
  }
  return { albedo, normals };
}

test("the default light radius preserves the library's exact output", () => {
  const { albedo, normals } = createBuffers(7, 5);
  const prepared = prepareNormalMapLighting(albedo, normals);
  const options = {
    ...defaultNormalMapLightOptions(albedo.width, albedo.height),
    position: { x: 2.4, y: 1.2 },
    height: 40,
    brightness: 400,
    ambient: 30,
  };

  assert.deepEqual(
    renderPreparedNormalMapLightingWithRadius(prepared, options, 32),
    renderPreparedNormalMapLighting(prepared, options)
  );
});

test("a smaller radius confines light falloff while preserving alpha", () => {
  const { albedo, normals } = createBuffers(9, 1);
  const prepared = prepareNormalMapLighting(albedo, normals);
  const options = {
    ...defaultNormalMapLightOptions(albedo.width, albedo.height),
    position: { x: 4, y: 0 },
    height: 10,
    brightness: 100,
    ambient: 0,
  };
  const wide = renderPreparedNormalMapLightingWithRadius(prepared, options, 32);
  const narrow = renderPreparedNormalMapLightingWithRadius(prepared, options, 8);

  assert.ok(narrow.data[8 * 4] < wide.data[8 * 4]);
  assert.equal(narrow.data[8 * 4 + 3], 255);
});

test("light color tints the rendered channels", () => {
  const { albedo, normals } = createBuffers(3, 1);
  const prepared = prepareNormalMapLighting(albedo, normals);
  const options = {
    ...defaultNormalMapLightOptions(albedo.width, albedo.height),
    position: { x: 1, y: 0 },
    height: 10,
    brightness: 100,
    ambient: 0,
    color: [255, 64, 32, 255],
  };
  const tinted = renderPreparedNormalMapLightingWithRadius(prepared, options, 32);
  const at = 1 * 4;

  assert.ok(tinted.data[at] > tinted.data[at + 1]);
  assert.ok(tinted.data[at + 1] > tinted.data[at + 2]);
});

