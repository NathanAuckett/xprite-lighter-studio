import { extractSubImage } from "./imageBuffers.js";

export function createNormalMapGeneration({
  state,
  els,
  writeBufferToCanvas,
  persistActiveFrameAliases,
  setComputeStatus,
  showError,
  requestViewportRender,
  updateRelightRender,
  getSquareViewportRelightRegion,
}) {
function detectPaintedLightAngle() {
  if (!state.lighterLoaded || !state.sprite) return null;

  const sampleRegion = getVisibleSpriteRegion(0, 1024);
  const sampleInput =
    sampleRegion.width === state.sprite.width && sampleRegion.height === state.sprite.height
      ? state.sprite
      : extractSubImage(state.sprite, sampleRegion);

  let rawResult = null;
  if (typeof state.lighter.estimatePaintedLight === "function") {
    rawResult = state.lighter.estimatePaintedLight(sampleInput);
  }
  if (
    (rawResult === null || rawResult === undefined) &&
    typeof state.lighter.createNormalMapGenerator === "function"
  ) {
    const tempGen = state.lighter.createNormalMapGenerator(sampleInput);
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

  const imgData = new ImageData(
    new Uint8ClampedArray(subData),
    subNormal.width,
    subNormal.height
  );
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
function scheduleRecompute(immediate = false, forceFull = false, delayMs = 500) {
  if (state.pendingRecomputeTimer !== null) {
    clearTimeout(state.pendingRecomputeTimer);
    state.pendingRecomputeTimer = null;
  }
  const seq = ++state.recomputeSeq;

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

function recomputeNormalMap({ forceFull = false, seq = state.recomputeSeq } = {}) {
  if (!state.lighterLoaded || !state.sprite) return;
  if (seq !== state.recomputeSeq) return;

  const t0 = performance.now();
  setComputeStatus(forceFull ? "Generating Full…" : "Generating…", "pending");

  try {
    const {
      createNormalMapGenerator,
      generateNormalMap,
      createLightMaskGenerator,
      defaultLightMaskOptions,
      prepareNormalMapLighting,
    } = state.lighter;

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

    const regionKey = `${region.x},${region.y},${region.width},${region.height}`;
    const inputSlice = isFullCover ? state.sprite : extractSubImage(state.sprite, region);

    let subNormal;
    if (typeof createNormalMapGenerator === "function") {
      if (
        !state.generatorInstance ||
        state.generatorSpriteRef !== state.sprite ||
        state.generatorRegionKey !== regionKey
      ) {
        state.generatorInstance = createNormalMapGenerator(inputSlice);
        state.generatorSpriteRef = state.sprite;
        state.generatorRegionKey = regionKey;
      }
      subNormal = state.generatorInstance.generate(genOpts);
    } else {
      subNormal = generateNormalMap(inputSlice, genOpts);
    }

    if (seq !== state.recomputeSeq) return;

    if (isFullCover) {
      state.normal = subNormal;
      writeBufferToCanvas(subNormal, state.normalCanvas, state.normalCtx);
      state.normalIsFull = true;
    } else {
      compositeNormalRegion(subNormal, region);
      state.normalIsFull = false;
    }

    persistActiveFrameAliases();
    state.downloadReady = true;

    // Prepare relighting cache for the active region if relight preview is enabled
    if (
      state.relight.enabled &&
      typeof createLightMaskGenerator === "function" &&
      typeof prepareNormalMapLighting === "function"
    ) {
      const relightRegion = getSquareViewportRelightRegion();
      const relightInput =
        relightRegion.x === region.x &&
        relightRegion.y === region.y &&
        relightRegion.width === region.width &&
        relightRegion.height === region.height
          ? inputSlice
          : extractSubImage(state.sprite, relightRegion);
      const relightNormal =
        relightRegion.x === region.x &&
        relightRegion.y === region.y &&
        relightRegion.width === region.width &&
        relightRegion.height === region.height
          ? subNormal
          : extractSubImage(state.normal, relightRegion);

      const mask = createLightMaskGenerator(relightInput).generate(defaultLightMaskOptions());
      state.preparedLighting = prepareNormalMapLighting(relightInput, relightNormal, mask);
      state.preparedRegion = relightRegion;
      persistActiveFrameAliases();
      updateRelightRender();
    } else {
      state.preparedLighting = null;
      state.preparedRegion = null;
      persistActiveFrameAliases();
    }

    const dt = Math.max(1, Math.round(performance.now() - t0));
    const modeTag = isFullCover ? "Full" : `ROI ${region.width}×${region.height}`;
    setComputeStatus(`${modeTag} · ${dt} ms`, "success");

    requestViewportRender();
  } catch (err) {
    setComputeStatus("Error", "error");
    showError(`Normal generation error: ${err?.message || err}`);
  }
}

  return {
    detectPaintedLightAngle,
    compositeNormalRegion,
    getVisibleSpriteRegion,
    scheduleRecompute,
    recomputeNormalMap,
  };
}
