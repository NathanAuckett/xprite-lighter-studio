import {
  applyBackgroundKey,
  detectBackgroundColor,
} from "./backgroundKeying.js";

export function createStudioFrameManager({
  state,
  els,
  writeBufferToCanvas,
  savePersistedAppState,
  schedulePersistedStateSave,
  requestViewportRender,
  recomputeNormalMap,
  generateNormalMapAsync,
  updateRelightRender,
  setComputeStatus,
  showError,
  scheduleRecompute,
  persistFramesToDatabase,
  syncControlsFromState,
  detectPaintedLightAngle,
  fitToViewport,
}) {
function createFrameRecord(spriteObj, meta = {}, index = 0) {
  const sourceCanvas = document.createElement("canvas");
  sourceCanvas.width = spriteObj.width;
  sourceCanvas.height = spriteObj.height;
  const sourceCtx = sourceCanvas.getContext("2d");
  writeBufferToCanvas(
    applyBackgroundKey(spriteObj, state.background),
    sourceCanvas,
    sourceCtx
  );

  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = spriteObj.width;
  normalCanvas.height = spriteObj.height;
  const normalCtx = normalCanvas.getContext("2d");

  const relightCanvas = document.createElement("canvas");
  relightCanvas.width = spriteObj.width;
  relightCanvas.height = spriteObj.height;
  const relightCtx = relightCanvas.getContext("2d");

  return {
    id: `${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`,
    baseName: meta.baseName || `sprite_${index}`,
    fileHandle: meta.fileHandle ?? null,
    sprite: spriteObj,
    sourceCanvas,
    normal: {
      width: spriteObj.width,
      height: spriteObj.height,
      data: new Uint8ClampedArray(spriteObj.width * spriteObj.height * 4),
    },
    normalCanvas,
    normalCtx,
    normalIsFull: false,
    normalCoverage: [],
    normalRevision: 0,
    relightCanvas,
    relightCtx,
    relightDrawnRegion: null,
    preparedLighting: null,
    preparedRegion: null,
    generatorInstance: null,
    generatorRegionKey: null,
    thumbUrl: createFrameThumbnail(sourceCanvas),
  };
}

function createFrameThumbnail(sourceCanvas) {
  const maxDimension = 128;
  const scale = Math.min(
    1,
    maxDimension / Math.max(sourceCanvas.width, sourceCanvas.height)
  );
  const thumbnail = document.createElement("canvas");
  thumbnail.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  thumbnail.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const ctx = thumbnail.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, 0, 0, thumbnail.width, thumbnail.height);
  return thumbnail.toDataURL("image/png");
}

function refreshBackgroundMask() {
  for (const frame of state.frames) {
    writeBufferToCanvas(
      applyBackgroundKey(frame.sprite, state.background),
      frame.sourceCanvas
    );
    frame.thumbUrl = createFrameThumbnail(frame.sourceCanvas);
  }
  requestViewportRender();
}

/**
 * Point state's active frame shortcuts to state.frames[state.activeFrameIndex].
 */
function syncActiveFrameAliases() {
  const frame = state.frames[state.activeFrameIndex] || null;
  if (!frame) {
    state.sprite = null;
    state.sourceFileHandle = null;
    state.sourceFileName = "sprite";
    state.sourceCanvas = null;
    state.normal = null;
    state.normalCanvas = null;
    state.normalCtx = null;
    state.normalIsFull = false;
    state.normalCoverage = [];
    state.normalRevision = 0;
    state.relightCanvas = null;
    state.relightCtx = null;
    state.relightDrawnRegion = null;
    state.relightLightPosition = null;
    state.preparedLighting = null;
    state.preparedRegion = null;
    state.generatorInstance = null;
    state.generatorSpriteRef = null;
    state.generatorRegionKey = null;
    return null;
  }

  state.sprite = frame.sprite;
  state.sourceFileHandle = frame.fileHandle;
  state.sourceFileName = frame.baseName;
  state.sourceCanvas = frame.sourceCanvas;
  state.normal = frame.normal;
  state.normalCanvas = frame.normalCanvas;
  state.normalCtx = frame.normalCtx;
  state.normalIsFull = frame.normalIsFull;
  state.normalCoverage = frame.normalCoverage;
  state.normalRevision = frame.normalRevision;
  state.relightCanvas = frame.relightCanvas;
  state.relightCtx = frame.relightCtx;
  state.relightDrawnRegion = frame.relightDrawnRegion;
  state.relightLightPosition = null;
  state.preparedLighting = frame.preparedLighting;
  state.preparedRegion = frame.preparedRegion;
  state.generatorInstance = frame.generatorInstance;
  state.generatorSpriteRef = frame.sprite;
  state.generatorRegionKey = frame.generatorRegionKey;
  return frame;
}

/**
 * Persist any updated normal/generator/relight fields back onto the active frame record.
 */
function persistActiveFrameAliases() {
  const frame = state.frames[state.activeFrameIndex];
  if (!frame) return;
  frame.normal = state.normal;
  frame.normalIsFull = state.normalIsFull;
  frame.normalCoverage = state.normalCoverage;
  frame.normalRevision = state.normalRevision;
  frame.preparedLighting = state.preparedLighting;
  frame.preparedRegion = state.preparedRegion;
  frame.relightDrawnRegion = state.relightDrawnRegion;
  frame.generatorInstance = state.generatorInstance;
  frame.generatorRegionKey = state.generatorRegionKey;
}

/**
 * Invalidate generated normal maps & relight caches across all frames when parameters change.
 */
function invalidateAllFrames() {
  for (const f of state.frames) {
    f.normalIsFull = false;
    f.normalCoverage = [];
    f.normalRevision++;
    f.preparedLighting = null;
    f.preparedRegion = null;
  }
  state.normalIsFull = false;
  state.normalCoverage = [];
  state.normalRevision = state.frames[state.activeFrameIndex]?.normalRevision ?? 0;
  state.preparedLighting = null;
  state.preparedRegion = null;
}

/**
 * Render the bottom thumbnail strip for all frames in state.frames.
 */
function updateFrameStripSelection(scrollIntoView = true) {
  if (scrollIntoView) {
    requestAnimationFrame(() => {
      document
        .querySelector(`#frame-strip [data-frame-index="${state.activeFrameIndex}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    });
  }
  updateTimelineHeaderUI();
}

function updateTimelineHeaderUI() {
  const total = state.frames.length;
  const current = total > 0 ? state.activeFrameIndex + 1 : 0;
  state.frameCounterLabel = `Frame ${current} / ${total}`;
  state.playPauseDisabled = total <= 1 && !state.isPlaying;
}

/**
 * Switch the active frame and display or generate its normal map.
 */
function selectFrame(index, { scrollIntoView = true, skipCompute = false } = {}) {
  if (state.frames.length === 0) return;
  const clamped = ((index % state.frames.length) + state.frames.length) % state.frames.length;
  state.activeFrameIndex = clamped;
  const frame = syncActiveFrameAliases();
  if (!frame) return;
  if (state.isPlaying) {
    savePersistedAppState();
  } else {
    schedulePersistedStateSave();
  }

  const pixelCount = frame.sprite.width * frame.sprite.height;
  state.metaDimensions = `${frame.sprite.width} × ${frame.sprite.height} px`;
  state.metaPixels = `${pixelCount.toLocaleString()} px`;

  updateFrameStripSelection(scrollIntoView);

  if (!skipCompute) {
    if (!frame.normalIsFull && state.lighterLoaded) {
      recomputeNormalMap({ forceFull: !state.roiMode });
    } else if (state.relight.enabled) {
      updateRelightRender();
    } else {
      requestViewportRender();
    }
  } else {
    if (state.relight.enabled) {
      updateRelightRender();
    } else {
      requestViewportRender();
    }
  }
}

/**
 * Generate full-resolution normal maps for every frame in state.frames using current options.
 */
async function ensureAllFramesGenerated() {
  if (!state.lighterLoaded || state.frames.length === 0) return false;

  const ungeneratedIndices = [];
  for (let i = 0; i < state.frames.length; i++) {
    if (!state.frames[i].normalIsFull) {
      ungeneratedIndices.push(i);
    }
  }

  if (ungeneratedIndices.length === 0) return true;

  const token = ++state.batchGenerationToken;
  state.isBatchGenerating = true;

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

  const t0 = performance.now();

  try {
    for (let step = 0; step < ungeneratedIndices.length; step++) {
      if (token !== state.batchGenerationToken) return false;

      const frameIdx = ungeneratedIndices[step];
      const frame = state.frames[frameIdx];
      if (!frame || frame.normalIsFull) continue;

      setComputeStatus(`Generating frames ${step + 1}/${ungeneratedIndices.length}…`, "pending");

      // Yield a frame so UI progress stays smooth and responsive
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (token !== state.batchGenerationToken) return false;

      const fullNormal = await generateNormalMapAsync(
        frame.sprite,
        genOpts,
        `${frame.id}:full`
      );
      if (token !== state.batchGenerationToken) return false;

      frame.normal = fullNormal;
      writeBufferToCanvas(fullNormal, frame.normalCanvas, frame.normalCtx);
      frame.normalIsFull = true;
      frame.normalRevision++;
      frame.normalCoverage = [
        { x: 0, y: 0, width: frame.sprite.width, height: frame.sprite.height },
      ];
      frame.generatorInstance = null;
      frame.generatorRegionKey = null;
      frame.preparedLighting = null;
      frame.preparedRegion = null;

      if (frameIdx === state.activeFrameIndex) {
        syncActiveFrameAliases();
        if (state.relight.enabled) {
          updateRelightRender();
        } else {
          requestViewportRender();
        }
      }
    }

    const dt = Math.max(1, Math.round(performance.now() - t0));
    setComputeStatus(`All ${state.frames.length} frames · ${dt} ms`, "success");
    state.downloadReady = true;
    return true;
  } catch (err) {
    if (token !== state.batchGenerationToken || err?.name === "AbortError") return false;
    setComputeStatus("Error", "error");
    showError(`Batch normal generation error: ${err?.message || err}`);
    return false;
  } finally {
    if (token === state.batchGenerationToken) {
      state.isBatchGenerating = false;
    }
  }
}

function stopPlayback() {
  state.batchGenerationToken++;
  state.isPlaying = false;
  if (state.playbackTimer !== null) {
    clearInterval(state.playbackTimer);
    state.playbackTimer = null;
  }
  updateTimelineHeaderUI();
}

function restartPlaybackInterval() {
  if (state.playbackTimer !== null) {
    clearInterval(state.playbackTimer);
    state.playbackTimer = null;
  }
  if (!state.isPlaying || state.frames.length <= 1) return;
  const safeFps = Math.max(1, Math.min(60, Number(state.fps) || 12));
  const intervalMs = Math.max(16, Math.round(1000 / safeFps));
  state.playbackTimer = setInterval(() => {
    if (!state.isPlaying || state.frames.length <= 1) {
      stopPlayback();
      return;
    }
    const nextIdx = (state.activeFrameIndex + 1) % state.frames.length;
    selectFrame(nextIdx, { scrollIntoView: true, skipCompute: true });
  }, intervalMs);
}

async function startPlayback() {
  if (state.frames.length <= 1) return;
  if (state.isBatchGenerating) return;

  const ok = await ensureAllFramesGenerated();
  if (!ok || state.frames.length <= 1) return;

  state.isPlaying = true;
  updateTimelineHeaderUI();
  restartPlaybackInterval();
}

function setFrames(frameInputs, options = {}) {
  if (!Array.isArray(frameInputs) || frameInputs.length === 0) return;
  stopPlayback();

  const restoreState = options.restoreState;
  state.sourceDirectoryHandle = options.directoryHandle ?? null;
  state.frames = frameInputs.map((item, idx) =>
    createFrameRecord(
      item.sprite,
      { baseName: item.baseName, fileHandle: item.fileHandle },
      idx
    )
  );
  if (!restoreState) {
    const detectedColor = detectBackgroundColor(state.frames[0].sprite);
    if (detectedColor) state.background.color = detectedColor;
    refreshBackgroundMask();
  }
  state.activeFrameIndex = restoreState
    ? Math.max(0, Math.min(state.frames.length - 1, restoreState.activeFrameIndex))
    : 0;
  const activeFrame = syncActiveFrameAliases();
  if (!activeFrame) return;

  // Auto-enable Viewport ROI for large images (> 262k px, e.g. > 512x512)
  const pixelCount = activeFrame.sprite.width * activeFrame.sprite.height;
  state.roiMode = restoreState ? restoreState.roiMode : pixelCount > 262144;

  state.downloadReady = false;
  state.metaDimensions = `${activeFrame.sprite.width} × ${activeFrame.sprite.height} px`;
  state.metaPixels = `${pixelCount.toLocaleString()} px`;

  // Start at 1x if larger than the viewport; otherwise zoom to fit
  const rect = els.viewportContainer.getBoundingClientRect();
  const pad = 48;
  const availW = Math.max(64, rect.width - pad * 2);
  const availH = Math.max(64, rect.height - pad * 2);
  const contentW =
    state.viewMode === "side-by-side"
      ? activeFrame.sprite.width * 2 + 24
      : activeFrame.sprite.width;
  const contentH = activeFrame.sprite.height;

  if (contentW > availW || contentH > availH) {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    requestViewportRender();
  } else {
    fitToViewport();
  }

  if (restoreState) {
    state.zoom = Math.max(0.05, Math.min(64, restoreState.zoom));
    state.panX = restoreState.panX;
    state.panY = restoreState.panY;
    requestViewportRender();
  }

  // Estimate painted light from frame 0
  if (state.lighterLoaded) {
    try {
      const estAngle = detectPaintedLightAngle();
      if (estAngle !== null) {
        state.estimatedLightLabel = `Est. Light: ${estAngle}°`;
        state.options.paintedLightAngle = estAngle;
        syncControlsFromState();
      } else {
        state.estimatedLightLabel = "Est. Light: None";
      }
    } catch (err) {
      state.estimatedLightLabel = "Est. Light: —";
      showError(`Auto light estimate error: ${err?.message || err}`);
    }
  }
  updateTimelineHeaderUI();
  scheduleRecompute(true);
  if (!options.skipPersistence) {
    persistFramesToDatabase();
    schedulePersistedStateSave();
  }
}

/**
 * Convenience wrapper for loading a single sprite as a 1-frame sequence.
 */
function setSprite(spriteObj, meta = {}) {
  setFrames([
    {
      sprite: spriteObj,
      baseName: meta.baseName || "sprite",
      fileHandle: meta.fileHandle ?? null,
    },
  ]);
}

  return {
    createFrameRecord,
    syncActiveFrameAliases,
    persistActiveFrameAliases,
    invalidateAllFrames,
    updateFrameStripSelection,
    updateTimelineHeaderUI,
    selectFrame,
    ensureAllFramesGenerated,
    stopPlayback,
    restartPlaybackInterval,
    startPlayback,
    setFrames,
    setSprite,
    refreshBackgroundMask,
  };
}
