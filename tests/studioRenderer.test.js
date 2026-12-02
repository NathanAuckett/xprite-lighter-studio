import assert from "node:assert/strict";
import test from "node:test";
import { shouldShowRelightPreview } from "../src/services/studioRenderer.js";

test("keeps the existing relight preview visible while its cache is refreshed", () => {
  assert.equal(
    shouldShowRelightPreview({
      relight: { enabled: true },
      preparedLighting: null,
      relightDrawnRegion: { x: 10, y: 20, width: 512, height: 512 },
    }),
    true
  );
});

test("does not show a relight preview when disabled or never rendered", () => {
  assert.equal(
    shouldShowRelightPreview({
      relight: { enabled: false },
      preparedLighting: { workerKey: "frame:1" },
      relightDrawnRegion: { x: 0, y: 0, width: 512, height: 512 },
    }),
    false
  );
  assert.equal(
    shouldShowRelightPreview({
      relight: { enabled: true },
      preparedLighting: null,
      relightDrawnRegion: null,
    }),
    false
  );
});
