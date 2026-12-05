import { extractSubImage, resizePixelBuffer } from "./imageBuffers.js";
import { createNormalMapWorkerClient } from "./normalMapWorkerClient.js";
import { addCoverageRegion, getUncoveredRegions } from "./regionCoverage.js";
import { applyBackgroundKey } from "./backgroundKeying.js";

export function createNormalMapGeneration({
  state,
  els,
  writeBufferToCanvas,
  persistActiveFrameAliases,
  setComputeStatus,
  showError,
  requestViewportRender,
  updateRelightRender,
}) {
const workerClient = createNormalMapWorkerClient();
const spriteIds = new WeakMap();
let nextSpriteId = 0;

function getSpriteId(sprite) {
  let id = spriteIds.get(sprite);
  if (!id) {
    id = `sprite-${++nextSpriteId}`;
    spriteIds.set(sprite, id);
  }
  return id;
}

function detectPaintedLightAngle() {
  if (!state.lighterLoaded || !state.sprite) return null;

  const sampleRegion = getVisibleSpriteRegion(0, 1024);
  const sampleInput =
    sampleRegion.width === state.sprite.width && sampleRegion.height === state.sprite.height
      ? state.sprite
      : extractSubImage(state.sprite, sampleRegion);
  const reducedInput = resizePixelBuffer(sampleInput, 512);

  let rawResult = null;
  if (typeof state.lighter.estimatePaintedLight === "function") {
    rawResult = state.lighter.estimatePaintedLight(reducedInput);
  }
  if (
    (rawResult === null || rawResult === undefined) &&
    typeof state.lighter.createNormalMapGenerator === "function"
  ) {
    const tempGen = state.lighter.createNormalMapGenerator(reducedInput);
    if (typeof tempGen.suggestPaintedLightAngle === "function") {
      rawResult = tempGen.suggestPaintedLightAngle();
    }
  }

  const angle =
    typeof rawResult === "number"
      ? rawResult
      : rawResult && typeof rawResult.angle === "number"
      ? rawResult.angle
      : null;

  if (angle === null || Number.isNaN(angle)) return null;

  // Normalize angle into [-180, 180] to match the slider range
  let normalized = Math.round(((angle + 180) % 360 + 360) % 360 - 180);
  if (normalized === -180 && angle > 0) normalized = 180;
  return normalized;
}

/**
 * Blit a generated sub-image into the full normal buffer and normalCanvas.
 */
function compositeNormalRegion(subNormal, region) {
  if (!subNormal || !subNormal.data || !state.normal || !state.normal.data) return;
  const x = Math.max(0, Math.min(state.normal.width - 1, Math.floor(region.x)));
  const y = Math.max(0, Math.min(state.normal.height - 1, Math.floor(region.y)));
  const width = Math.max(1, Math.min(subNormal.width, state.normal.width - x));
  const height = Math.max(1, Math.min(subNormal.height, state.normal.height - y));
  const dstStride = state.normal.width * 4;
  const srcStride = subNormal.width * 4;
  const copyBytes = width * 4;
  const subData = subNormal.data;
  const normData = state.normal.data;
  for (let row = 0; row < height; row++) {
    const dstOffset = (y + row) * dstStride + x * 4;
    const srcOffset = row * srcStride;
    normData.set(
      subData.subarray(srcOffset, srcOffset + copyBytes),
      dstOffset
    );
  }

  const imgData = new ImageData(subData, subNormal.width, subNormal.height);
  state.normalCtx.putImageData(imgData, x, y);
}

/**
 * Compute the sprite pixel bounds currently visible inside the viewport (+ optional halo padding).
 */
function getVisibleSpriteRegion(paddingPx = 48, maxDim = Infinity) {
  const w = state.sprite.width;
  const h = state.sprite.height;
  const rect = els.viewportContainer.getBoundingClientRect();
  const swCss = w * state.zoom;
  const shCss = h * state.zoom;
  const cx = rect.width / 2 + state.panX;
  const cy = rect.height / 2 + state.panY;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  const panels = [];
  if (state.viewMode === "side-by-side") {
    const gapCss = 24;
    const totalW = swCss * 2 + gapCss;
    const leftX = cx - totalW / 2;
    const rightX = leftX + swCss + gapCss;
    const topY = cy - shCss / 2;
    panels.push({ x: leftX, y: topY });
    panels.push({ x: rightX, y: topY });
  } else {
    panels.push({ x: cx - swCss / 2, y: cy - shCss / 2 });
  }

  for (const p of panels) {
    const visLeft = Math.max(0, p.x);
    const visTop = Math.max(0, p.y);
    const visRight = Math.min(rect.width, p.x + swCss);
    const visBottom = Math.min(rect.height, p.y + shCss);

    if (visRight > visLeft && visBottom > visTop) {
      const sx0 = Math.floor((visLeft - p.x) / state.zoom);
      const sy0 = Math.floor((visTop - p.y) / state.zoom);
      const sx1 = Math.ceil((visRight - p.x) / state.zoom);
      const sy1 = Math.ceil((visBottom - p.y) / state.zoom);
      minX = Math.min(minX, sx0);
      minY = Math.min(minY, sy0);
      maxX = Math.max(maxX, sx1);
      maxY = Math.max(maxY, sy1);
    }
  }

  // Fallback if sprite is completely panned off-screen
  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    minY = 0;
    maxX = Math.min(w, 512);
    maxY = Math.min(h, 512);
  }

  let x0 = Math.max(0, minX - paddingPx);
  let y0 = Math.max(0, minY - paddingPx);
  let x1 = Math.min(w, maxX + paddingPx);
  let y1 = Math.min(h, maxY + paddingPx);

  if (x1 - x0 > maxDim) {
    const midX = Math.floor((x0 + x1) / 2);
    x0 = Math.max(0, midX - Math.floor(maxDim / 2));
    x1 = Math.min(w, x0 + maxDim);
  }
  if (y1 - y0 > maxDim) {
    const midY = Math.floor((y0 + y1) / 2);
    y0 = Math.max(0, midY - Math.floor(maxDim / 2));
    y1 = Math.min(h, y0 + maxDim);
  }

  return {
    x: x0,
    y: y0,
    width: Math.max(1, x1 - x0),
    height: Math.max(1, y1 - y0),
  };
}

/**
 * Debounce/coalesce recomputation so rapid slider drags never queue up stale work.
 */
function scheduleRecompute(immediate = false, forceFull = false, delayMs = 120) {
  if (state.pendingRecomputeTimer !== null) {
    clearTimeout(state.pendingRecomputeTimer);
    state.pendingRecomputeTimer = null;
  }
  const seq = ++state.recomputeSeq;
  workerClient.cancelPending();

  if (immediate) {
    recomputeNormalMap({ forceFull, seq });
    return;
  }

  setComputeStatus("Pending…", "pending");

  state.pendingRecomputeTimer = setTimeout(() => {
    state.pendingRecomputeTimer = null;
    if (seq !== state.recomputeSeq) return;
    setTimeout(() => {
      if (seq !== state.recomputeSeq) return;
      requestAnimationFrame(() => {
        if (seq !== state.recomputeSeq) return;
        recomputeNormalMap({ forceFull, seq });
      });
    }, 0);
  }, delayMs);
}

async function recomputeNormalMap({ forceFull = false, seq } = {}) {
  if (seq === undefined) {
    if (state.pendingRecomputeTimer !== null) {
      clearTimeout(state.pendingRecomputeTimer);
      state.pendingRecomputeTimer = null;
    }
    seq = ++state.recomputeSeq;
    workerClient.cancelPending();
  }
  if (!state.lighterLoaded || !state.sprite) return false;
  if (seq !== state.recomputeSeq) return false;
  const sprite = state.sprite;

  const t0 = performance.now();
  setComputeStatus(forceFull ? "Generating Full…" : "Generating…", "pending");

  try {
    const genOpts = {
      preset: state.options.preset,
      shapeStrength: Number(state.options.shapeStrength),
      normalStrength: Number(state.options.normalStrength),
      smoothing: Number(state.options.smoothing),
      facets: Number(state.options.facets),
      paintedLightAngle: Number(state.options.paintedLightAngle),
      paintedLightInfluence: Number(state.options.paintedLightInfluence),
      mergeOutlines: Boolean(state.options.mergeOutlines),
      invertY: Boolean(state.options.invertY),
    };

    const useRoi = state.roiMode && !forceFull;
    const region = useRoi
      ? getVisibleSpriteRegion(48)
      : { x: 0, y: 0, width: state.sprite.width, height: state.sprite.height };

    const isFullCover =
      region.x === 0 &&
      region.y === 0 &&
      region.width === state.sprite.width &&
      region.height === state.sprite.height;

    if (getUncoveredRegions(region, state.normalCoverage || []).length === 0) {
      if (state.relight.enabled) updateRelightRender();
      const modeTag = isFullCover ? "Full" : `ROI ${region.width}×${region.height}`;
      setComputeStatus(`Cached ${modeTag}`, "success");
      requestViewportRender();
      return true;
    }

    const regionKey = `${region.x},${region.y},${region.width},${region.height}`;
    const rawInputSlice = isFullCover ? state.sprite : extractSubImage(state.sprite, region);
    const inputSlice = applyBackgroundKey(rawInputSlice, state.background);
    const frameId = state.frames?.[state.activeFrameIndex]?.id || getSpriteId(sprite);
    const backgroundKey = state.background.hide ? state.background.color : "unkeyed";
    const subNormal = await workerClient.generate(
      inputSlice,
      genOpts,
      `${frameId}:${regionKey}:${backgroundKey}`,
      {
        transferInput: !isFullCover,
        onPreview: (preview) => {
          if (seq !== state.recomputeSeq || state.sprite !== sprite) return;
          const uncoveredRegions = getUncoveredRegions(region, state.normalCoverage || []);
          if (uncoveredRegions.length === 0) return;
          const previewCanvas = document.createElement("canvas");
          previewCanvas.width = preview.width;
          previewCanvas.height = preview.height;
          const previewCtx = previewCanvas.getContext("2d");
          previewCtx.putImageData(
            new ImageData(new Uint8ClampedArray(preview.data), preview.width, preview.height),
            0,
            0
          );
          state.normalCtx.imageSmoothingEnabled = false;
          for (const uncovered of uncoveredRegions) {
            const sx = ((uncovered.x - region.x) / region.width) * preview.width;
            const sy = ((uncovered.y - region.y) / region.height) * preview.height;
            const sw = (uncovered.width / region.width) * preview.width;
            const sh = (uncovered.height / region.height) * preview.height;
            state.normalCtx.drawImage(
              previewCanvas,
              sx,
              sy,
              sw,
              sh,
              uncovered.x,
              uncovered.y,
              uncovered.width,
              uncovered.height
            );
          }
          requestViewportRender();
        },
      }
    );

    if (seq !== state.recomputeSeq || state.sprite !== sprite) return false;

    if (isFullCover) {
      state.normal = subNormal;
      writeBufferToCanvas(subNormal, state.normalCanvas, state.normalCtx);
      state.normalIsFull = true;
      state.normalCoverage = [{ x: 0, y: 0, width: sprite.width, height: sprite.height }];
    } else {
      compositeNormalRegion(subNormal, region);
      state.normalIsFull = false;
      state.normalCoverage = addCoverageRegion(state.normalCoverage || [], region);
    }
    state.generatorInstance = null;
    state.generatorSpriteRef = sprite;
    state.generatorRegionKey = null;
    state.normalRevision++;
    state.preparedLighting = null;
    state.preparedRegion = null;

    persistActiveFrameAliases();
    state.downloadReady = true;

    if (state.relight.enabled) updateRelightRender();

    const dt = Math.max(1, Math.round(performance.now() - t0));
    const modeTag = isFullCover ? "Full" : `ROI ${region.width}×${region.height}`;
    setComputeStatus(`${modeTag} · ${dt} ms`, "success");

    requestViewportRender();
    return true;
  } catch (err) {
    if (seq !== state.recomputeSeq || state.sprite !== sprite || err?.name === "AbortError") {
      return false;
    }
    setComputeStatus("Error", "error");
    showError(`Normal generation error: ${err?.message || err}`);
    return false;
  }
}

function generateNormalMapAsync(sprite, options, cacheKey) {
  const input = applyBackgroundKey(sprite, state.background);
  const backgroundKey = state.background.hide ? state.background.color : "unkeyed";
  return workerClient.generate(input, options, `${cacheKey}:${backgroundKey}`, {
    transferInput: false,
  });
}

  return {
    detectPaintedLightAngle,
    compositeNormalRegion,
    getVisibleSpriteRegion,
    scheduleRecompute,
    recomputeNormalMap,
    generateNormalMapAsync,
    cancel: workerClient.terminate,
  };
}
