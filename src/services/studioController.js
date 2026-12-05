import { createSampleSprite } from "./sampleSprites.js";
import { extractSubImage } from "./imageBuffers.js";
import { decodeImageFile } from "./imageFiles.js";
import { getNormalMapEngine } from "./normalMapEngine.js";
import { getPresetData, validatePresetData } from "./presetData.js";
import { createStudioPersistence } from "./studioPersistence.js";
import { createStudioExporter } from "./studioExport.js";
import { createStudioRenderer } from "./studioRenderer.js";
import { createViewportInteractions } from "./viewportInteractions.js";
import { bindStudioControls } from "./studioControls.js";
import { createStudioFrameManager } from "./studioFrames.js";
import { createNormalMapGeneration } from "./normalMapGeneration.js";
import { createRelightWorkerClient } from "./relightWorkerClient.js";
import { applyBackgroundKey, detectBackgroundColor } from "./backgroundKeying.js";
import {
  createStudioState,
  DEFAULT_OPTIONS,
  DEFAULT_RELIGHT,
} from "../stores/studioState.js";

export function mountStudio(state = createStudioState()) {

    /**
     * Pixel-Art Normal Map Studio
     * Uses @xprite/lighter to generate & inspect pixel-art normal maps
     * with high-zoom nearest-neighbor rendering and live relight previewing.
     */

    const naturalCollator = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: "base",
    });

    // Application State
    // Cached DOM Elements
    const els = {
      fileInput: document.getElementById("file-input"),
      sampleBtn: document.getElementById("sample-btn"),
      sampleAnimBtn: document.getElementById("sample-anim-btn"),
      downloadDropdown: document.getElementById("download-dropdown"),
      downloadBtn: document.getElementById("download-btn"),
      downloadMenu: document.getElementById("download-menu"),
      dropZone: document.getElementById("drop-zone"),
      viewportContainer: document.getElementById("viewport-container"),
      mainCanvas: document.getElementById("main-canvas"),
      timelineBar: document.getElementById("timeline-bar"),
      playPauseBtn: document.getElementById("play-pause-btn"),
      iconPlay: document.getElementById("icon-play"),
      iconPause: document.getElementById("icon-pause"),
      playPauseLabel: document.getElementById("play-pause-label"),
      fpsInput: document.getElementById("fps-input"),
      frameCounter: document.getElementById("frame-counter"),
      frameStrip: document.getElementById("frame-strip"),
      overlayControls: document.getElementById("overlay-controls"),
      sliderOverlayOpacity: document.getElementById("slider-overlayOpacity"),
      valOverlayOpacity: document.getElementById("val-overlayOpacity"),
      presetOpenBtn: document.getElementById("preset-open-btn"),
      presetModal: document.getElementById("preset-modal"),
      presetCloseBtn: document.getElementById("preset-close-btn"),
      roiToggleBtn: document.getElementById("roi-toggle-btn"),
      fullGenBtn: document.getElementById("full-gen-btn"),
      zoomFitBtn: document.getElementById("zoom-fit-btn"),
      zoomReadout: document.getElementById("zoom-readout"),
      gridToggleBtn: document.getElementById("grid-toggle-btn"),
      presetSelect: document.getElementById("preset-select"),
      presetJson: document.getElementById("preset-json"),
      presetDownloadBtn: document.getElementById("preset-download-btn"),
      presetLoadBtn: document.getElementById("preset-load-btn"),
      presetApplyBtn: document.getElementById("preset-apply-btn"),
      presetFileInput: document.getElementById("preset-file-input"),
      resetDefaultsBtn: document.getElementById("reset-defaults-btn"),
      sliderShapeStrength: document.getElementById("slider-shapeStrength"),
      valShapeStrength: document.getElementById("val-shapeStrength"),
      sliderNormalStrength: document.getElementById("slider-normalStrength"),
      valNormalStrength: document.getElementById("val-normalStrength"),
      sliderSmoothing: document.getElementById("slider-smoothing"),
      valSmoothing: document.getElementById("val-smoothing"),
      sliderFacets: document.getElementById("slider-facets"),
      valFacets: document.getElementById("val-facets"),
      sliderPaintedLightAngle: document.getElementById("slider-paintedLightAngle"),
      valPaintedLightAngle: document.getElementById("val-paintedLightAngle"),
      autoEstimateBtn: document.getElementById("auto-estimate-btn"),
      sliderPaintedLightInfluence: document.getElementById("slider-paintedLightInfluence"),
      valPaintedLightInfluence: document.getElementById("val-paintedLightInfluence"),
      toggleMergeOutlines: document.getElementById("toggle-mergeOutlines"),
      toggleInvertY: document.getElementById("toggle-invertY"),
      toggleRelight: document.getElementById("toggle-relight"),
      relightControls: document.getElementById("relight-controls"),
      sliderRelightAngle: document.getElementById("slider-relightAngle"),
      valRelightAngle: document.getElementById("val-relightAngle"),
      sliderRelightHeight: document.getElementById("slider-relightHeight"),
      valRelightHeight: document.getElementById("val-relightHeight"),
      sliderRelightRadius: document.getElementById("slider-relightRadius"),
      valRelightRadius: document.getElementById("val-relightRadius"),
      sliderRelightBrightness: document.getElementById("slider-relightBrightness"),
      valRelightBrightness: document.getElementById("val-relightBrightness"),
      sliderRelightAmbient: document.getElementById("slider-relightAmbient"),
      valRelightAmbient: document.getElementById("val-relightAmbient"),
      inputRelightColor: document.getElementById("input-relightColor"),
      inputBackgroundColor: document.getElementById("input-backgroundColor"),
      toggleHideBackground: document.getElementById("toggle-hideBackground"),
      detectBackgroundBtn: document.getElementById("detect-background-btn"),
      sampleBackgroundBtn: document.getElementById("sample-background-btn"),
    };

    const mainCtx = els.mainCanvas.getContext("2d");
    const relightWorkerClient = createRelightWorkerClient();

    function showError(msg) {
      state.statusMessage = msg;
      state.statusVisible = true;
    }

    function hideError() {
      state.statusVisible = false;
    }

    function setComputeStatus(message, tone = "ready") {
      state.computeStatus = message;
      state.computeStatusTone = tone;
    }

    const persistence = createStudioPersistence({
      state,
      getPresetData,
      validatePresetData,
      getPresetDraft: () => state.presetDraft,
      onError: showError,
    });
    const {
      readAppState: readPersistedAppState,
      saveAppState: savePersistedAppState,
      scheduleAppStateSave: schedulePersistedStateSave,
      readFrames: readPersistedFrames,
      persistFrames: persistFramesToDatabase,
      reportError: reportPersistenceError,
    } = persistence;

    /**
     * Copy a { width, height, data: Uint8ClampedArray } buffer onto an HTMLCanvasElement.
     */
    function writeBufferToCanvas(imgObj, targetCanvas, existingCtx = null) {
      if (targetCanvas.width !== imgObj.width) targetCanvas.width = imgObj.width;
      if (targetCanvas.height !== imgObj.height) targetCanvas.height = imgObj.height;
      const ctx = existingCtx || targetCanvas.getContext("2d");
      const imgData = new ImageData(imgObj.data, imgObj.width, imgObj.height);
      ctx.putImageData(imgData, 0, 0);
    }

    /**
     * Draw a crisp transparency checkerboard background inside a clipped region.
     */
    let checkerPattern = null;
    let checkerPatternTile = 0;
    function drawCheckerboard(ctx, x, y, w, h, dpr) {
      const tile = Math.max(4, Math.round(8 * dpr));
      if (!checkerPattern || checkerPatternTile !== tile) {
        const patternCanvas = document.createElement("canvas");
        patternCanvas.width = tile * 2;
        patternCanvas.height = tile * 2;
        const patternCtx = patternCanvas.getContext("2d");
        patternCtx.fillStyle = "#16181f";
        patternCtx.fillRect(0, 0, tile * 2, tile * 2);
        patternCtx.fillStyle = "#212530";
        patternCtx.fillRect(0, 0, tile, tile);
        patternCtx.fillRect(tile, tile, tile, tile);
        checkerPattern = ctx.createPattern(patternCanvas, "repeat");
        checkerPatternTile = tile;
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = checkerPattern;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    /**
     * Initialize the bundled @xprite/lighter module.
     */
    async function initLighterModule() {
      try {
        const mod = getNormalMapEngine();
        if (!mod || typeof mod.generateNormalMap !== "function") {
          throw new Error("Loaded module did not export generateNormalMap.");
        }
        state.lighter = mod;
        state.lighterLoaded = true;
        state.moduleStatus = "ready";

        if (state.sprite) {
          scheduleRecompute(true);
        }
      } catch (err) {
        state.moduleStatus = "error";
        showError(`Failed to initialize @xprite/lighter: ${err?.message || err}`);
      }
    }

    /**
     * Load one or more { sprite, baseName, fileHandle } items into state.frames and trigger normal generation.
     */
    let generationService;
    let appliedBackground = { ...state.background };
    let latestRelightRenderSeq = 0;
    let resizeSettleTimer = null;
    const frameManager = createStudioFrameManager({
      state,
      els,
      writeBufferToCanvas,
      savePersistedAppState,
      schedulePersistedStateSave,
      requestViewportRender: (...args) => requestViewportRender(...args),
      recomputeNormalMap: (...args) => generationService.recomputeNormalMap(...args),
      generateNormalMapAsync: (...args) => generationService.generateNormalMapAsync(...args),
      updateRelightRender,
      setComputeStatus,
      showError,
      scheduleRecompute: (...args) => generationService.scheduleRecompute(...args),
      persistFramesToDatabase,
      syncControlsFromState,
      detectPaintedLightAngle: (...args) => generationService.detectPaintedLightAngle(...args),
      fitToViewport,
    });
    const {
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
    } = frameManager;

    /**
     * Step a range slider by `direction` (-1 or +1) clamped to min/max/step.
     */
    function stepSliderByWheel(sliderEl, direction) {
      const min = Number(sliderEl.min);
      const max = Number(sliderEl.max);
      const step = Number(sliderEl.step) || 1;
      const current = Number(sliderEl.value);
      const next = Math.min(max, Math.max(min, Number((current + direction * step).toFixed(6))));
      if (next === current) return false;
      sliderEl.value = String(next);
      sliderEl.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }

    /**
     * Attach mouse-wheel stepping while hovering over a range slider.
     */
    function enableSliderWheel(sliderEl, onWheelCommit = null) {
      let wheelCommitTimer = null;
      sliderEl.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          const dir = e.deltaY < 0 ? 1 : -1;
          const changed = stepSliderByWheel(sliderEl, dir);
          if (changed && typeof onWheelCommit === "function") {
            if (wheelCommitTimer !== null) clearTimeout(wheelCommitTimer);
            wheelCommitTimer = setTimeout(() => {
              wheelCommitTimer = null;
              onWheelCommit(Number(sliderEl.value));
            }, 500);
          }
        },
        { passive: false }
      );
    }

    function getRelightPreviewViewportRect(viewportWidth, viewportHeight) {
      const marginCss = 32;
      const safeZoom = Math.max(0.05, state.zoom);
      const side = Math.max(
        1,
        Math.min(
          Math.max(1, viewportWidth - marginCss * 2),
          Math.max(1, viewportHeight - marginCss * 2),
          state.sprite.width * safeZoom,
          state.sprite.height * safeZoom,
          1024 * safeZoom
        )
      );
      const anchorX = state.viewMode === "side-by-side" ? viewportWidth * 0.75 : viewportWidth / 2;
      const x = Math.max(0, Math.min(viewportWidth - side, anchorX - side / 2));
      const y = Math.max(0, Math.min(viewportHeight - side, viewportHeight / 2 - side / 2));
      return { x, y, width: side, height: side };
    }

    /**
     * Select a fixed-size sprite region under the viewport's anchored relight preview box.
     */
    function getSquareViewportRelightRegion() {
      const w = state.sprite.width;
      const h = state.sprite.height;
      const rect = els.viewportContainer.getBoundingClientRect();
      const swCss = w * state.zoom;
      const shCss = h * state.zoom;
      const cx = rect.width / 2 + state.panX;
      const cy = rect.height / 2 + state.panY;

      let panelLeft = cx - swCss / 2;
      let panelTop = cy - shCss / 2;
      if (state.viewMode === "side-by-side") {
        const gapCss = 24;
        const totalW = swCss * 2 + gapCss;
        panelLeft = cx - totalW / 2 + swCss + gapCss;
      }

      const previewRect = getRelightPreviewViewportRect(rect.width, rect.height);
      const safeZoom = Math.max(0.05, state.zoom);
      const sidePx = Math.max(
        1,
        Math.min(512, w, h, Math.floor(previewRect.width / safeZoom))
      );
      const targetLeft = (previewRect.x - panelLeft) / safeZoom;
      const targetRight = (previewRect.x + previewRect.width - panelLeft) / safeZoom;
      const targetTop = (previewRect.y - panelTop) / safeZoom;
      const targetBottom = (previewRect.y + previewRect.height - panelTop) / safeZoom;
      const focusX = (targetLeft + targetRight) / 2;
      const focusY = (targetTop + targetBottom) / 2;

      const placeRegion = (start, end, focus, dimension) => {
        if (start < 0) return 0;
        if (end > dimension) return dimension - sidePx;
        return Math.max(
          0,
          Math.min(dimension - sidePx, Math.floor(focus - sidePx / 2))
        );
      };

      return {
        x: placeRegion(targetLeft, targetRight, focusX, w),
        y: placeRegion(targetTop, targetBottom, focusY, h),
        width: sidePx,
        height: sidePx,
      };
    }

    /**
     * Render relighted sprite from cached prepared lighting data (scoped to active region).
     */
    function updateRelightRender() {
      if (!state.lighterLoaded || !state.sprite || !state.normal || !state.relight.enabled) return;

      const renderSeq = ++latestRelightRenderSeq;
      const region = getSquareViewportRelightRegion();
      const sprite = state.sprite;
      const normal = state.normal;
      const frameId = state.frames?.[state.activeFrameIndex]?.id || "active-frame";
      const normalRevision = state.normalRevision;
      const key = `${frameId}:${normalRevision}:${region.x},${region.y},${region.width},${region.height}`;
      const lx = state.relight.pointerPos
        ? state.relight.pointerPos.x - region.x
        : region.width * 0.5 +
          Math.cos((Number(state.relight.angle) * Math.PI) / 180) *
            Math.max(48, Math.min(region.width, region.height) * 0.35);
      const ly = state.relight.pointerPos
        ? state.relight.pointerPos.y - region.y
        : region.height * 0.5 -
          Math.sin((Number(state.relight.angle) * Math.PI) / 180) *
            Math.max(48, Math.min(region.width, region.height) * 0.35);

      const { defaultNormalMapLightOptions } = state.lighter;
      const colorMatch = /^#([0-9a-f]{6})$/i.exec(state.relight.color);
      if (!colorMatch) {
        showError("Light color must be a valid six-digit hex color.");
        return;
      }
      const hexColor = colorMatch[1];
      const lightOptions = {
        ...defaultNormalMapLightOptions(region.width, region.height),
        position: { x: lx, y: ly },
        height: Number(state.relight.height),
        brightness: Number(state.relight.brightness),
        ambient: Number(state.relight.ambient),
        radius: Number(state.relight.radius),
        color: [
          Number.parseInt(hexColor.slice(0, 2), 16),
          Number.parseInt(hexColor.slice(2, 4), 16),
          Number.parseInt(hexColor.slice(4, 6), 16),
          255,
        ],
        invertY: Boolean(state.options.invertY),
      };

      relightWorkerClient.render({
        key,
        getInput: () => ({
          sprite: applyBackgroundKey(extractSubImage(sprite, region), state.background),
          normal: extractSubImage(normal, region),
        }),
        options: lightOptions,
        onResult: (lit) => {
          if (
            renderSeq !== latestRelightRenderSeq ||
            state.sprite !== sprite ||
            state.normalRevision !== normalRevision ||
            !state.relight.enabled
          ) {
            return;
          }

          const fullW = sprite.width;
          const fullH = sprite.height;
          if (state.relightCanvas.width !== fullW || state.relightCanvas.height !== fullH) {
            state.relightCanvas.width = fullW;
            state.relightCanvas.height = fullH;
            state.relightDrawnRegion = null;
          }

          const previousRegion = state.relightDrawnRegion;
          const regionChanged =
            !previousRegion ||
            previousRegion.x !== region.x ||
            previousRegion.y !== region.y ||
            previousRegion.width !== region.width ||
            previousRegion.height !== region.height;
          if (previousRegion && regionChanged) {
            state.relightCtx.clearRect(
              previousRegion.x,
              previousRegion.y,
              previousRegion.width,
              previousRegion.height
            );
          }
          state.relightCtx.putImageData(
            new ImageData(new Uint8ClampedArray(lit.data), lit.width, lit.height),
            region.x,
            region.y
          );
          state.relightLightPosition = {
            x: region.x + lx,
            y: region.y + ly,
          };
          const preparedChanged = state.preparedLighting?.workerKey !== key;
          if (preparedChanged) {
            state.preparedLighting = { workerKey: key };
            state.preparedRegion = region;
          }
          if (regionChanged) state.relightDrawnRegion = { ...region };
          if (preparedChanged || regionChanged) persistActiveFrameAliases();
          requestViewportRender();
        },
        onError: (err) => showError(`Relight preview error: ${err?.message || err}`),
      });
    }

    /**
     * Coalesce relight renders onto requestAnimationFrame so mouse tracking stays smooth.
     */
    function scheduleRelightRender() {
      if (!state.relight.enabled) return;
      if (state.relightRenderQueued) return;
      state.relightRenderQueued = true;
      requestAnimationFrame(() => {
        state.relightRenderQueued = false;
        updateRelightRender();
      });
    }

    /**
     * Fit the sprite(s) comfortably inside the viewport canvas.
     */
    function fitToViewport() {
      if (!state.sprite) return;
      const rect = els.viewportContainer.getBoundingClientRect();
      const pad = 48;
      const availW = Math.max(64, rect.width - pad * 2);
      const availH = Math.max(64, rect.height - pad * 2);

      const contentW =
        state.viewMode === "side-by-side" ? state.sprite.width * 2 + 24 : state.sprite.width;
      const contentH = state.sprite.height;

      const rawZoom = Math.min(availW / contentW, availH / contentH);
      const clampedZoom = Math.max(0.05, Math.min(64, rawZoom >= 1 ? Math.floor(rawZoom) : rawZoom));

      state.zoom = clampedZoom;
      state.panX = 0;
      state.panY = 0;
      requestViewportRender();
      schedulePersistedStateSave();
    }

    function setZoom(newZoom, anchorClientX = null, anchorClientY = null) {
      const clamped = Math.max(0.05, Math.min(64, newZoom));
      if (anchorClientX !== null && anchorClientY !== null) {
        const rect = els.viewportContainer.getBoundingClientRect();
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const dx = anchorClientX - rect.left - cx - state.panX;
        const dy = anchorClientY - rect.top - cy - state.panY;
        const scaleRatio = clamped / state.zoom;
        state.panX -= dx * (scaleRatio - 1);
        state.panY -= dy * (scaleRatio - 1);
      }
      state.zoom = clamped;
      requestViewportRender();
      schedulePersistedStateSave();
      if (state.roiMode && !state.normalIsFull) {
        scheduleRecompute(false);
      }
    }

    /**
     * Load one or multiple image files, naturally sorted by filename, as animation frames.
     */
    async function loadImageFiles(entries) {
      const list = Array.from(entries || []).filter(Boolean);
      if (list.length === 0) return;
      hideError();

      const normalized = list.map((item) =>
        item instanceof File ? { file: item, fileHandle: null } : item
      );

      normalized.sort((a, b) =>
        naturalCollator.compare(a.file?.name || "", b.file?.name || "")
      );

      try {
        const decoded = [];
        for (const item of normalized) {
          decoded.push(await decodeImageFile(item.file, item.fileHandle));
        }
        setFrames(decoded);
      } catch (err) {
        showError(`Could not decode image(s): ${err?.message || err}`);
      }
    }

    const { renderViewport, requestViewportRender } = createStudioRenderer({
      state,
      els,
      mainCtx,
      drawCheckerboard,
      getRelightPreviewViewportRect,
    });
    generationService = createNormalMapGeneration({
      state,
      els,
      writeBufferToCanvas,
      persistActiveFrameAliases,
      setComputeStatus,
      showError,
      requestViewportRender,
      updateRelightRender,
    });
    const {
      detectPaintedLightAngle,
      compositeNormalRegion,
      getVisibleSpriteRegion,
      scheduleRecompute,
      recomputeNormalMap,
    } = generationService;
    const { exportNormalMaps, triggerBlobDownload } = createStudioExporter({
      state,
      ensureAllFramesGenerated,
      recomputeNormalMap,
      stopPlayback,
      writeBufferToCanvas,
      setComputeStatus,
      showError,
    });

    function applyBackgroundSettings() {
      if (
        appliedBackground.hide === state.background.hide &&
        appliedBackground.color === state.background.color
      ) {
        return;
      }

      const mapsNeedRegeneration = appliedBackground.hide || state.background.hide;
      appliedBackground = { ...state.background };
      frameManager.refreshBackgroundMask();
      if (mapsNeedRegeneration) {
        stopPlayback();
        invalidateAllFrames();
        scheduleRecompute(true);
      }
      refreshPresetJson();
      schedulePersistedStateSave();
    }

    function detectBackground() {
      const color = detectBackgroundColor(state.sprite);
      if (!color) {
        showError("Could not detect a background color on the image edges.");
        return;
      }
      state.background.color = color;
      applyBackgroundSettings();
      hideError();
    }

    async function openSplitDialog() {
      const frame = state.frames[state.activeFrameIndex];
      if (!frame) return;

      if (state.isPlaying) stopPlayback();
      state.splitDialogOpen = true;
      state.splitPreviewLoading = !frame.normalIsFull;
      if (!frame.normalIsFull) {
        const generated = await recomputeNormalMap({ forceFull: true });
        if (!generated || !frame.normalIsFull) {
          state.splitPreviewLoading = false;
          return;
        }
      }
      state.splitPreviewLoading = false;
    }

    function closeSplitDialog() {
      state.splitDialogOpen = false;
    }

    /**
     * Synchronize UI slider/checkbox states from state.options.
     */
    function syncControlsFromState() {
      refreshPresetJson();
    }

    function refreshPresetJson() {
      state.presetDraft = JSON.stringify(getPresetData(state), null, 2);
    }

    function applyPresetJson(jsonText) {
      const data = validatePresetData(JSON.parse(jsonText));
      stopPlayback();
      state.options = data.options;
      state.relight = { ...DEFAULT_RELIGHT, ...data.relight, pointerPos: null };
      state.background = data.background;
      appliedBackground = { ...state.background };
      state.overlayOpacity = data.overlayOpacity / 100;
      frameManager.refreshBackgroundMask();
      if (!state.relight.enabled) {
        state.preparedLighting = null;
        state.preparedRegion = null;
      }
      syncControlsFromState();
      invalidateAllFrames();
      scheduleRecompute(true);
      schedulePersistedStateSave();
      hideError();
    }

    function applyPersistedAppState(saved) {
      state.options = saved.settings.options;
      state.relight = { ...DEFAULT_RELIGHT, ...saved.settings.relight, pointerPos: null };
      state.background = saved.settings.background;
      appliedBackground = { ...state.background };
      state.overlayOpacity = saved.settings.overlayOpacity / 100;
      state.fps = saved.fps;
      state.viewMode = saved.viewMode;
      state.splitRatio = saved.splitRatio;
      state.roiMode = saved.roiMode;
      state.showGrid = saved.showGrid;

      syncControlsFromState();
      if (saved.presetDraft !== null) {
        state.presetDraft = saved.presetDraft;
      }
    }

    const controlBindings = bindStudioControls({
      state,
      els,
      actions: {
        applyPresetJson,
        applyBackgroundSettings,
        detectPaintedLightAngle,
        detectBackground,
        enableSliderWheel,
        exportNormalMaps,
        fitToViewport,
        hideError,
        invalidateAllFrames,
        loadImageFiles,
        openSplitDialog,
        refreshPresetJson,
        renderViewport,
        requestViewportRender,
        restartPlaybackInterval,
        schedulePersistedStateSave,
        scheduleRecompute,
        scheduleRelightRender,
        selectFrame,
        setComputeStatus,
        setFrames,
        setSprite,
        setZoom,
        showError,
        startPlayback,
        stopPlayback,
        syncControlsFromState,
        triggerBlobDownload,
        validatePresetData,
      },
    });

    const viewportInteractions = createViewportInteractions({
      state,
      setZoom,
      renderViewport,
      requestViewportRender,
      scheduleRelightRender,
      scheduleRecompute,
      schedulePersistedStateSave,
    });

    function handleViewportResize() {
      requestViewportRender();
      if (state.sprite && state.roiMode && !state.normalIsFull) {
        scheduleRecompute(false);
      }
      scheduleRelightRender();
      if (resizeSettleTimer !== null) window.clearTimeout(resizeSettleTimer);
      resizeSettleTimer = window.setTimeout(() => {
        resizeSettleTimer = null;
        requestViewportRender();
        if (state.sprite && state.roiMode && !state.normalIsFull) {
          scheduleRecompute(false);
        }
        updateRelightRender();
      }, 120);
    }

    const resizeObserver = new ResizeObserver(handleViewportResize);
    resizeObserver.observe(els.viewportContainer);
    window.addEventListener("resize", handleViewportResize);

    // Initialize Application
    async function initializeStudio() {
      let savedAppState = null;
      try {
        savedAppState = readPersistedAppState();
      } catch (err) {
        reportPersistenceError("Could not restore saved application settings", err);
      }
      if (savedAppState) {
        applyPersistedAppState(savedAppState);
      } else {
        syncControlsFromState();
      }

      let savedFrames = null;
      try {
        savedFrames = await readPersistedFrames();
      } catch (err) {
        reportPersistenceError("Could not restore saved images", err);
      }

      if (savedFrames?.length) {
        setFrames(savedFrames, { skipPersistence: true, restoreState: savedAppState });
        const pointerPos = savedAppState?.relightPointerPos;
        if (
          pointerPos &&
          state.sprite &&
          pointerPos.x < state.sprite.width &&
          pointerPos.y < state.sprite.height
        ) {
          state.relight.pointerPos = pointerPos;
        }
      } else {
        setFrames(
          [{ sprite: createSampleSprite(), baseName: "sprite", fileHandle: null }],
          savedAppState ? { restoreState: savedAppState } : {}
        );
      }
      schedulePersistedStateSave();
      initLighterModule();
    }

    initializeStudio();
    return {
      state,
      actions: {
        ...controlBindings,
        ...viewportInteractions,
        applyPresetJson,
        exportNormalMaps,
        fitToViewport,
        hideError,
        loadImageFiles,
        openSplitDialog,
        closeSplitDialog,
        selectFrame,
        setFrames,
        setSprite,
        setZoom,
        showError,
        startPlayback,
        stopPlayback,
        toggleGrid: () => {
          state.showGrid = !state.showGrid;
          renderViewport();
          schedulePersistedStateSave();
        },
      },
      dispose: () => {
        persistence.dispose();
        resizeObserver.disconnect();
        window.removeEventListener("resize", handleViewportResize);
        if (resizeSettleTimer !== null) {
          window.clearTimeout(resizeSettleTimer);
          resizeSettleTimer = null;
        }
        stopPlayback();
        generationService.cancel();
        relightWorkerClient.terminate();
      },
    };
}
