import { createSampleSprite, createSampleAnimationFrames } from "./sampleSprites.js";
import { extractSubImage } from "./imageBuffers.js";
import { decodeImageFile } from "./imageFiles.js";
import { createZipBlob } from "./zip.js";
import { getNormalMapEngine } from "./normalMapEngine.js";

export function mountStudio() {

    /**
     * Pixel-Art Normal Map Studio
     * Uses @xprite/lighter to generate & inspect pixel-art normal maps
     * with high-zoom nearest-neighbor rendering and live relight previewing.
     */

    const DEFAULT_OPTIONS = Object.freeze({
      preset: "object",
      shapeStrength: 50,
      normalStrength: 50,
      smoothing: 1,
      facets: 25,
      paintedLightAngle: 135,
      paintedLightInfluence: 60,
      mergeOutlines: true,
      invertY: false,
    });

    const DEFAULT_RELIGHT = Object.freeze({
      enabled: false,
      angle: 135,
      height: 40,
      brightness: 400,
      ambient: 30,
      pointerPos: null, // { x, y } in full sprite pixel coordinates when hovering preview
    });

    const PERSISTED_STATE_KEY = "xprite-lighter-studio-state-v1";
    const PERSISTENCE_DB_NAME = "xprite-lighter-studio";
    const PERSISTENCE_DB_VERSION = 1;
    let persistenceDbPromise = null;
    let persistenceSaveTimer = null;
    let framePersistenceQueue = Promise.resolve();
    let persistenceWarningShown = false;

    const naturalCollator = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: "base",
    });

    // Application State
    const state = {
      lighter: null,
      lighterLoaded: false,
      frames: [], // Array of frame records
      activeFrameIndex: 0,
      isPlaying: false,
      isBatchGenerating: false,
      batchGenerationToken: 0,
      fps: 12,
      playbackTimer: null,
      sourceDirectoryHandle: null,
      // Active frame aliases (synced via syncActiveFrameAliases)
      sprite: null, // { width, height, data: Uint8ClampedArray }
      sourceFileHandle: null,
      sourceFileName: "sprite",
      sourceCanvas: null,
      normal: null, // { width, height, data: Uint8ClampedArray }
      normalCanvas: null,
      normalCtx: null,
      normalIsFull: false,
      relightCanvas: null,
      relightCtx: null,
      preparedLighting: null,
      preparedRegion: null, // { x, y, width, height }
      generatorInstance: null,
      generatorSpriteRef: null,
      generatorRegionKey: null,
      estimatedLight: null,
      roiMode: true,
      pendingRecomputeTimer: null,
      recomputeSeq: 0,
      renderQueued: false,
      options: { ...DEFAULT_OPTIONS },
      relight: { ...DEFAULT_RELIGHT },
      isRightDraggingLight: false,
      viewMode: "split", // 'side-by-side' | 'split' | 'overlay' | 'normal' | 'source'
      overlayOpacity: 0.5,
      splitRatio: 0.5,
      zoom: 1,
      panX: 0,
      panY: 0,
      showGrid: true,
      isPanning: false,
      isDraggingSplit: false,
      lastPointerX: 0,
      lastPointerY: 0,
      cursorPixel: null,
      relightRenderQueued: false,
    };

    // Cached DOM Elements
    const els = {
      moduleBadge: document.getElementById("module-badge"),
      fileInput: document.getElementById("file-input"),
      sampleBtn: document.getElementById("sample-btn"),
      sampleAnimBtn: document.getElementById("sample-anim-btn"),
      downloadDropdown: document.getElementById("download-dropdown"),
      downloadBtn: document.getElementById("download-btn"),
      downloadMenu: document.getElementById("download-menu"),
      statusBanner: document.getElementById("status-banner"),
      statusMessage: document.getElementById("status-message"),
      dismissBannerBtn: document.getElementById("dismiss-banner-btn"),
      dropZone: document.getElementById("drop-zone"),
      dropOverlay: document.getElementById("drop-overlay"),
      viewportContainer: document.getElementById("viewport-container"),
      mainCanvas: document.getElementById("main-canvas"),
      splitHandle: document.getElementById("split-handle"),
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
      presetError: document.getElementById("preset-error"),
      roiToggleBtn: document.getElementById("roi-toggle-btn"),
      fullGenBtn: document.getElementById("full-gen-btn"),
      zoomFitBtn: document.getElementById("zoom-fit-btn"),
      zoomReadout: document.getElementById("zoom-readout"),
      gridToggleBtn: document.getElementById("grid-toggle-btn"),
      metaDimensions: document.getElementById("meta-dimensions"),
      metaPixels: document.getElementById("meta-pixels"),
      metaEstLight: document.getElementById("meta-est-light"),
      computeBadge: document.getElementById("compute-badge"),
      cursorReadout: document.getElementById("cursor-readout"),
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
      sliderRelightBrightness: document.getElementById("slider-relightBrightness"),
      valRelightBrightness: document.getElementById("val-relightBrightness"),
      sliderRelightAmbient: document.getElementById("slider-relightAmbient"),
      valRelightAmbient: document.getElementById("val-relightAmbient"),
    };

    const mainCtx = els.mainCanvas.getContext("2d");

    function showError(msg) {
      els.statusMessage.textContent = msg;
      els.statusBanner.classList.remove("hidden");
    }

    function hideError() {
      els.statusBanner.classList.add("hidden");
    }

    els.dismissBannerBtn.addEventListener("click", hideError);

    function updateZoomReadout() {
      els.zoomReadout.textContent = `${state.zoom.toFixed(2)}x`;
    }

    /**
     * Copy a { width, height, data: Uint8ClampedArray } buffer onto an HTMLCanvasElement.
     */
    function writeBufferToCanvas(imgObj, targetCanvas, existingCtx = null) {
      if (targetCanvas.width !== imgObj.width) targetCanvas.width = imgObj.width;
      if (targetCanvas.height !== imgObj.height) targetCanvas.height = imgObj.height;
      const ctx = existingCtx || targetCanvas.getContext("2d");
      const imgData = new ImageData(new Uint8ClampedArray(imgObj.data), imgObj.width, imgObj.height);
      ctx.putImageData(imgData, 0, 0);
    }

    /**
     * Draw a crisp transparency checkerboard background inside a clipped region.
     */
    function drawCheckerboard(ctx, x, y, w, h, dpr) {
      const tile = Math.max(4, Math.round(8 * dpr));
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      ctx.fillStyle = "#16181f";
      ctx.fillRect(x, y, w, h);

      ctx.fillStyle = "#212530";
      const startCol = Math.floor(x / tile);
      const endCol = Math.ceil((x + w) / tile);
      const startRow = Math.floor(y / tile);
      const endRow = Math.ceil((y + h) / tile);

      for (let r = startRow; r < endRow; r++) {
        for (let c = startCol; c < endCol; c++) {
          if ((r + c) % 2 === 0) {
            ctx.fillRect(c * tile, r * tile, tile, tile);
          }
        }
      }
      ctx.restore();
    }

    /**
     * Create a complete frame record with dedicated offscreen canvases and thumbnail URL.
     */
    function createFrameRecord(spriteObj, meta = {}, index = 0) {
      const sourceCanvas = document.createElement("canvas");
      sourceCanvas.width = spriteObj.width;
      sourceCanvas.height = spriteObj.height;
      const sourceCtx = sourceCanvas.getContext("2d");
      writeBufferToCanvas(spriteObj, sourceCanvas, sourceCtx);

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
        relightCanvas,
        relightCtx,
        preparedLighting: null,
        preparedRegion: null,
        generatorInstance: null,
        generatorRegionKey: null,
        thumbUrl: sourceCanvas.toDataURL("image/png"),
      };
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
        state.relightCanvas = null;
        state.relightCtx = null;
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
      state.relightCanvas = frame.relightCanvas;
      state.relightCtx = frame.relightCtx;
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
      frame.preparedLighting = state.preparedLighting;
      frame.preparedRegion = state.preparedRegion;
      frame.generatorInstance = state.generatorInstance;
      frame.generatorRegionKey = state.generatorRegionKey;
    }

    /**
     * Invalidate generated normal maps & relight caches across all frames when parameters change.
     */
    function invalidateAllFrames() {
      for (const f of state.frames) {
        f.normalIsFull = false;
        f.preparedLighting = null;
        f.preparedRegion = null;
      }
      state.normalIsFull = false;
      state.preparedLighting = null;
      state.preparedRegion = null;
      updateFrameStripStatusDots();
    }

    /**
     * Render the bottom thumbnail strip for all frames in state.frames.
     */
    function renderFrameStrip() {
      els.frameStrip.innerHTML = "";
      const total = state.frames.length;

      state.frames.forEach((frame, idx) => {
        const isActive = idx === state.activeFrameIndex;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.role = "option";
        btn.ariaSelected = isActive ? "true" : "false";
        btn.dataset.frameIndex = String(idx);
        btn.title = `#${idx + 1} — ${frame.baseName} (${frame.sprite.width}×${frame.sprite.height})`;
        btn.className = isActive
          ? "group relative shrink-0 w-12 h-12 rounded-lg checkerboard border-2 border-indigo-400 shadow-[0_0_0_2px_rgba(99,102,241,0.28)] overflow-hidden transition"
          : "group relative shrink-0 w-12 h-12 rounded-lg checkerboard border border-slate-700/90 hover:border-slate-500 opacity-80 hover:opacity-100 overflow-hidden transition";

        const img = document.createElement("img");
        img.src = frame.thumbUrl;
        img.alt = frame.baseName;
        img.className = "w-full h-full object-contain pixelated pointer-events-none";
        btn.appendChild(img);

        // Frame number badge
        const badge = document.createElement("span");
        badge.textContent = `${idx + 1}`;
        badge.className = isActive
          ? "absolute top-0.5 left-0.5 px-1 rounded bg-indigo-600/95 text-[9px] font-mono font-semibold text-white leading-tight pointer-events-none"
          : "absolute top-0.5 left-0.5 px-1 rounded bg-slate-950/85 text-[9px] font-mono text-slate-300 leading-tight pointer-events-none";
        btn.appendChild(badge);

        // Normal-generated status dot
        const dot = document.createElement("span");
        dot.className = frame.normalIsFull
          ? "frame-status-dot absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.9)] pointer-events-none"
          : "frame-status-dot absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-slate-500/70 pointer-events-none";
        btn.appendChild(dot);

        btn.addEventListener("click", () => {
          if (state.isPlaying) {
            stopPlayback();
          }
          selectFrame(idx, { scrollIntoView: false });
        });

        els.frameStrip.appendChild(btn);
      });

      updateTimelineHeaderUI();
    }

    function updateFrameStripStatusDots() {
      const buttons = els.frameStrip.querySelectorAll("button[data-frame-index]");
      buttons.forEach((btn) => {
        const idx = Number(btn.dataset.frameIndex);
        const frame = state.frames[idx];
        const dot = btn.querySelector(".frame-status-dot");
        if (frame && dot) {
          dot.className = frame.normalIsFull
            ? "frame-status-dot absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.9)] pointer-events-none"
            : "frame-status-dot absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-slate-500/70 pointer-events-none";
        }
      });
    }

    function updateFrameStripSelection(scrollIntoView = true) {
      const buttons = els.frameStrip.querySelectorAll("button[data-frame-index]");
      buttons.forEach((btn) => {
        const idx = Number(btn.dataset.frameIndex);
        const isActive = idx === state.activeFrameIndex;
        btn.ariaSelected = isActive ? "true" : "false";
        btn.className = isActive
          ? "group relative shrink-0 w-12 h-12 rounded-lg checkerboard border-2 border-indigo-400 shadow-[0_0_0_2px_rgba(99,102,241,0.28)] overflow-hidden transition"
          : "group relative shrink-0 w-12 h-12 rounded-lg checkerboard border border-slate-700/90 hover:border-slate-500 opacity-80 hover:opacity-100 overflow-hidden transition";

        const badge = btn.querySelector("span");
        if (badge) {
          badge.className = isActive
            ? "absolute top-0.5 left-0.5 px-1 rounded bg-indigo-600/95 text-[9px] font-mono font-semibold text-white leading-tight pointer-events-none"
            : "absolute top-0.5 left-0.5 px-1 rounded bg-slate-950/85 text-[9px] font-mono text-slate-300 leading-tight pointer-events-none";
        }

        if (isActive && scrollIntoView) {
          btn.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
        }
      });
      updateTimelineHeaderUI();
    }

    function updateTimelineHeaderUI() {
      const total = state.frames.length;
      const current = total > 0 ? state.activeFrameIndex + 1 : 0;
      els.frameCounter.textContent = `Frame ${current} / ${total}`;
      els.playPauseBtn.disabled = total <= 1 && !state.isPlaying;

      if (state.isPlaying) {
        els.iconPlay.classList.add("hidden");
        els.iconPause.classList.remove("hidden");
        els.playPauseLabel.textContent = "Pause";
        els.playPauseBtn.className =
          "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition min-w-[82px]";
      } else {
        els.iconPlay.classList.remove("hidden");
        els.iconPause.classList.add("hidden");
        els.playPauseLabel.textContent = "Play";
        els.playPauseBtn.className =
          "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none text-white transition min-w-[82px]";
      }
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
      els.metaDimensions.textContent = `${frame.sprite.width} × ${frame.sprite.height} px`;
      els.metaPixels.textContent = `${pixelCount.toLocaleString()} px`;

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

      const { createNormalMapGenerator, generateNormalMap } = state.lighter;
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

          els.computeBadge.textContent = `Generating frames ${step + 1}/${ungeneratedIndices.length}…`;
          els.computeBadge.className =
            "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-amber-300";

          // Yield a frame so UI progress stays smooth and responsive
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (token !== state.batchGenerationToken) return false;

          const fullRegionKey = `0,0,${frame.sprite.width},${frame.sprite.height}`;
          let fullNormal;
          if (typeof createNormalMapGenerator === "function") {
            if (!frame.generatorInstance || frame.generatorRegionKey !== fullRegionKey) {
              frame.generatorInstance = createNormalMapGenerator(frame.sprite);
              frame.generatorRegionKey = fullRegionKey;
            }
            fullNormal = frame.generatorInstance.generate(genOpts);
          } else {
            fullNormal = generateNormalMap(frame.sprite, genOpts);
          }

          frame.normal = fullNormal;
          writeBufferToCanvas(fullNormal, frame.normalCanvas, frame.normalCtx);
          frame.normalIsFull = true;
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

          updateFrameStripStatusDots();
        }

        const dt = Math.max(1, Math.round(performance.now() - t0));
        els.computeBadge.textContent = `All ${state.frames.length} frames · ${dt} ms`;
        els.computeBadge.className =
          "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-emerald-300";
        els.downloadBtn.disabled = false;
        return true;
      } catch (err) {
        els.computeBadge.textContent = "Error";
        els.computeBadge.className =
          "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-rose-300";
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
        els.moduleBadge.textContent = "@xprite/lighter ready";
        els.moduleBadge.className =
          "hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30";

        if (state.sprite) {
          scheduleRecompute(true);
        }
      } catch (err) {
        els.moduleBadge.textContent = "CDN load failed";
        els.moduleBadge.className =
          "hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono bg-rose-500/15 text-rose-300 border border-rose-500/30";
        showError(`Failed to initialize @xprite/lighter: ${err?.message || err}`);
      }
    }

    /**
     * Load one or more { sprite, baseName, fileHandle } items into state.frames and trigger normal generation.
     */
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
      state.activeFrameIndex = restoreState
        ? Math.max(0, Math.min(state.frames.length - 1, restoreState.activeFrameIndex))
        : 0;
      const activeFrame = syncActiveFrameAliases();
      if (!activeFrame) return;

      // Auto-enable Viewport ROI for large images (> 262k px, e.g. > 512x512)
      const pixelCount = activeFrame.sprite.width * activeFrame.sprite.height;
      state.roiMode = restoreState ? restoreState.roiMode : pixelCount > 262144;
      updateRoiToggleUI();

      els.metaDimensions.textContent = `${activeFrame.sprite.width} × ${activeFrame.sprite.height} px`;
      els.metaPixels.textContent = `${pixelCount.toLocaleString()} px`;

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
        updateZoomReadout();
        requestViewportRender();
      } else {
        fitToViewport();
      }

      if (restoreState) {
        state.zoom = Math.max(0.05, Math.min(64, restoreState.zoom));
        state.panX = restoreState.panX;
        state.panY = restoreState.panY;
        updateZoomReadout();
        requestViewportRender();
      }

      // Estimate painted light from frame 0
      if (state.lighterLoaded) {
        try {
          const estAngle = detectPaintedLightAngle();
          if (estAngle !== null) {
            els.metaEstLight.textContent = `Est. Light: ${estAngle}°`;
            state.options.paintedLightAngle = estAngle;
            syncControlsFromState();
          } else {
            els.metaEstLight.textContent = "Est. Light: None";
          }
        } catch (err) {
          els.metaEstLight.textContent = "Est. Light: —";
          showError(`Auto light estimate error: ${err?.message || err}`);
        }
      }

      renderFrameStrip();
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

    /**
     * Detect painted light angle from the active sprite/ROI using @xprite/lighter APIs.
     * Supports both `estimatePaintedLight(sprite)` and `generator.suggestPaintedLightAngle()`.
     */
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

    function updateRoiToggleUI() {
      els.roiToggleBtn.className = state.roiMode
        ? "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600/20 text-indigo-300 border border-indigo-500/50 transition"
        : "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-400 border border-slate-800 transition";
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

      els.computeBadge.textContent = "Pending…";
      els.computeBadge.className =
        "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-amber-300";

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

    /**
     * Recompute the normal map (viewport ROI or full image) using @xprite/lighter.
     */
    function recomputeNormalMap({ forceFull = false, seq = state.recomputeSeq } = {}) {
      if (!state.lighterLoaded || !state.sprite) return;
      if (seq !== state.recomputeSeq) return;

      const t0 = performance.now();
      els.computeBadge.textContent = forceFull ? "Generating Full…" : "Generating…";
      els.computeBadge.className =
        "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-amber-300";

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
        updateFrameStripStatusDots();
        els.downloadBtn.disabled = false;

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
        els.computeBadge.textContent = `${modeTag} · ${dt} ms`;
        els.computeBadge.className =
          "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-emerald-300";

        requestViewportRender();
      } catch (err) {
        els.computeBadge.textContent = "Error";
        els.computeBadge.className =
          "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-rose-300";
        showError(`Normal generation error: ${err?.message || err}`);
      }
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
        Math.min(1024, w, h, Math.floor(previewRect.width / safeZoom))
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
     * Render relighted sprite cheaply from cached prepared lighting data (scoped to active region).
     */
    function updateRelightRender() {
      if (!state.lighterLoaded || !state.sprite || !state.normal || !state.relight.enabled) return;

      try {
        const {
          createLightMaskGenerator,
          defaultLightMaskOptions,
          defaultNormalMapLightOptions,
          prepareNormalMapLighting,
          renderPreparedNormalMapLighting,
        } = state.lighter;

        const targetRegion = getSquareViewportRelightRegion();
        const regionChanged =
          !state.preparedRegion ||
          state.preparedRegion.x !== targetRegion.x ||
          state.preparedRegion.y !== targetRegion.y ||
          state.preparedRegion.width !== targetRegion.width ||
          state.preparedRegion.height !== targetRegion.height;

        if (!state.preparedLighting || regionChanged) {
          const inputSlice = extractSubImage(state.sprite, targetRegion);
          const normSlice = extractSubImage(state.normal, targetRegion);
          const mask = createLightMaskGenerator(inputSlice).generate(defaultLightMaskOptions());
          state.preparedLighting = prepareNormalMapLighting(inputSlice, normSlice, mask);
          state.preparedRegion = targetRegion;
          persistActiveFrameAliases();
        }

        const region = state.preparedRegion;
        const fullW = state.sprite.width;
        const fullH = state.sprite.height;

        let lx;
        let ly;
        if (state.relight.pointerPos) {
          lx = state.relight.pointerPos.x - region.x;
          ly = state.relight.pointerPos.y - region.y;
        } else {
          const rad = (Number(state.relight.angle) * Math.PI) / 180;
          const orbitRadius = Math.max(48, Math.min(region.width, region.height) * 0.35);
          lx = region.width * 0.5 + Math.cos(rad) * orbitRadius;
          ly = region.height * 0.5 - Math.sin(rad) * orbitRadius;
        }

        const baseLightOpts = defaultNormalMapLightOptions(region.width, region.height);
        const lit = renderPreparedNormalMapLighting(state.preparedLighting, {
          ...baseLightOpts,
          position: { x: lx, y: ly },
          height: Number(state.relight.height),
          brightness: Number(state.relight.brightness),
          ambient: Number(state.relight.ambient),
          invertY: Boolean(state.options.invertY),
        });

        if (state.relightCanvas.width !== fullW || state.relightCanvas.height !== fullH) {
          state.relightCanvas.width = fullW;
          state.relightCanvas.height = fullH;
        }
        state.relightCtx.clearRect(0, 0, fullW, fullH);
        const imgData = new ImageData(new Uint8ClampedArray(lit.data), region.width, region.height);
        state.relightCtx.putImageData(imgData, region.x, region.y);

        requestViewportRender();
      } catch (err) {
        showError(`Relight preview error: ${err?.message || err}`);
      }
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
      updateZoomReadout();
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
      updateZoomReadout();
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

    /**
     * Encode a frame's normal map canvas into a PNG Blob.
     */
    async function frameNormalToPngBlob(frame) {
      const exportCanvas = document.createElement("canvas");
      writeBufferToCanvas(frame.normal, exportCanvas);
      return await new Promise((resolve) => exportCanvas.toBlob(resolve, "image/png"));
    }

    /**
     * Trigger a browser download for a Blob with a given filename.
     */
    function triggerBlobDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }

    /**
     * Export normal map PNG(s) according to the selected dropdown option:
     * - "current": current active frame as <baseName>_normal.png
     * - "all-indexed": all frames as <baseName>_n<index>.png (folder picker if supported, else single .zip)
     * - "all-original": all frames as <baseName>.png (folder picker if supported, else single .zip)
     */
    async function exportNormalMaps(mode = "current") {
      if (!state.sprite || state.frames.length === 0) return;

      if (mode === "current") {
        if (!state.normalIsFull) {
          recomputeNormalMap({ forceFull: true });
        }
        const activeFrame = state.frames[state.activeFrameIndex];
        const blob = await frameNormalToPngBlob(activeFrame);
        if (!blob) {
          showError("Failed to encode normal map PNG.");
          return;
        }

        const suggestedName = `${state.sourceFileName}_normal.png`;

        if (typeof window.showSaveFilePicker === "function") {
          try {
            const pickerOpts = {
              suggestedName,
              types: [
                {
                  description: "PNG Image",
                  accept: { "image/png": [".png"] },
                },
              ],
            };
            if (state.sourceFileHandle) {
              pickerOpts.startIn = state.sourceFileHandle;
            }

            const handle = await window.showSaveFilePicker(pickerOpts);
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            state.sourceFileHandle = handle;
            activeFrame.fileHandle = handle;
            return;
          } catch (err) {
            if (err?.name === "AbortError") return;
          }
        }

        triggerBlobDownload(blob, suggestedName);
        return;
      }

      // Batch export ("all-indexed" or "all-original")
      const wasPlaying = state.isPlaying;
      if (wasPlaying) stopPlayback();

      const ok = await ensureAllFramesGenerated();
      if (!ok) return;

      // Ensure unique filenames inside the folder or ZIP even if two inputs shared a stem
      const usedNames = new Set();
      const getUniqueFileName = (frame, idx) => {
        const base =
          mode === "all-indexed" ? `${frame.baseName}_n${idx}` : `${frame.baseName}`;
        let candidate = `${base}.png`;
        let suffix = 2;
        while (usedNames.has(candidate.toLowerCase())) {
          candidate = `${base}_${suffix}.png`;
          suffix++;
        }
        usedNames.add(candidate.toLowerCase());
        return candidate;
      };

      // 1) If browser supports showDirectoryPicker (Chromium), save all PNGs directly into one chosen folder
      if (typeof window.showDirectoryPicker === "function") {
        try {
          const dirOpts = { mode: "readwrite" };
          if (state.sourceDirectoryHandle) {
            dirOpts.startIn = state.sourceDirectoryHandle;
          } else if (state.sourceFileHandle) {
            dirOpts.startIn = state.sourceFileHandle;
          }
          const dirHandle = await window.showDirectoryPicker(dirOpts);
          state.sourceDirectoryHandle = dirHandle;

          for (let i = 0; i < state.frames.length; i++) {
            const frame = state.frames[i];
            const blob = await frameNormalToPngBlob(frame);
            if (!blob) continue;
            const fileName = getUniqueFileName(frame, i);
            const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
          }

          els.computeBadge.textContent = `Saved ${state.frames.length} PNGs`;
          els.computeBadge.className =
            "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-emerald-300";
          return;
        } catch (err) {
          if (err?.name === "AbortError") return;
          // Fall through to ZIP archive if directory picker is blocked
        }
      }

      // 2) Firefox / non-directory-picker fallback: bundle all PNGs into a single .zip so only one save dialog opens
      els.computeBadge.textContent = `Packing ${state.frames.length} PNGs into ZIP…`;
      els.computeBadge.className =
        "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-amber-300";

      const zipEntries = [];
      for (let i = 0; i < state.frames.length; i++) {
        const frame = state.frames[i];
        const blob = await frameNormalToPngBlob(frame);
        if (!blob) continue;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        zipEntries.push({
          name: getUniqueFileName(frame, i),
          data: bytes,
        });
      }

      if (zipEntries.length === 0) {
        showError("No normal maps were available to export.");
        return;
      }

      const zipBlob = createZipBlob(zipEntries);
      const firstStem = (state.frames[0]?.baseName || "normals").replace(/[_\-\d]+$/, "") || state.frames[0]?.baseName || "normals";
      const zipName =
        mode === "all-indexed"
          ? `${firstStem}_normals_indexed.zip`
          : `${firstStem}_normals.zip`;

      triggerBlobDownload(zipBlob, zipName);

      els.computeBadge.textContent = `Exported ${zipEntries.length} PNGs (.zip)`;
      els.computeBadge.className =
        "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-emerald-300";
    }

    /**
     * Draw a 1px pixel grid overlay ONLY for grid lines visible inside the canvas viewport.
     */
    function drawPixelGrid(ctx, x, y, drawW, drawH, imgW, imgH, zoom, cw, ch) {
      if (!state.showGrid || zoom < 8) return;

      const stepX = drawW / imgW;
      const stepY = drawH / imgH;

      const startCol = Math.max(1, Math.floor((0 - x) / stepX));
      const endCol = Math.min(imgW - 1, Math.ceil((cw - x) / stepX));
      const startRow = Math.max(1, Math.floor((0 - y) / stepY));
      const endRow = Math.min(imgH - 1, Math.ceil((ch - y) / stepY));

      const visTop = Math.max(0, y);
      const visBottom = Math.min(ch, y + drawH);
      const visLeft = Math.max(0, x);
      const visRight = Math.min(cw, x + drawW);

      if (visBottom <= visTop || visRight <= visLeft) return;

      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();

      for (let i = startCol; i <= endCol; i++) {
        const gx = Math.round(x + i * stepX) + 0.5;
        ctx.moveTo(gx, visTop);
        ctx.lineTo(gx, visBottom);
      }
      for (let j = startRow; j <= endRow; j++) {
        const gy = Math.round(y + j * stepY) + 0.5;
        ctx.moveTo(visLeft, gy);
        ctx.lineTo(visRight, gy);
      }
      ctx.stroke();
      ctx.restore();
    }

    /**
     * Blit only the visible sub-rectangle of an offscreen image canvas to avoid rasterizing millions of off-screen pixels.
     */
    function drawCulledImage(ctx, imgCanvas, destX, destY, destW, destH, cw, ch) {
      if (!imgCanvas || imgCanvas.width === 0 || destW <= 0 || destH <= 0) return;

      const visLeft = Math.max(0, destX);
      const visTop = Math.max(0, destY);
      const visRight = Math.min(cw, destX + destW);
      const visBottom = Math.min(ch, destY + destH);

      if (visRight <= visLeft || visBottom <= visTop) return;

      const scaleX = imgCanvas.width / destW;
      const scaleY = imgCanvas.height / destH;

      const sx = Math.max(0, Math.floor((visLeft - destX) * scaleX));
      const sy = Math.max(0, Math.floor((visTop - destY) * scaleY));
      const sx2 = Math.min(imgCanvas.width, Math.ceil((visRight - destX) * scaleX));
      const sy2 = Math.min(imgCanvas.height, Math.ceil((visBottom - destY) * scaleY));

      const sw = sx2 - sx;
      const sh = sy2 - sy;
      if (sw <= 0 || sh <= 0) return;

      const dx = destX + sx / scaleX;
      const dy = destY + sy / scaleY;
      const dw = sw / scaleX;
      const dh = sh / scaleY;

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(imgCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
    }

    /**
     * Main viewport rendering routine (nearest-neighbor + viewport culling at high magnification).
     */
    function renderViewport() {
      const rect = els.viewportContainer.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const cw = Math.max(1, Math.floor(rect.width * dpr));
      const ch = Math.max(1, Math.floor(rect.height * dpr));

      if (els.mainCanvas.width !== cw) els.mainCanvas.width = cw;
      if (els.mainCanvas.height !== ch) els.mainCanvas.height = ch;

      mainCtx.save();
      mainCtx.clearRect(0, 0, cw, ch);
      mainCtx.imageSmoothingEnabled = false;

      if (!state.sprite) {
        mainCtx.restore();
        return;
      }

      const sw = state.sprite.width * state.zoom * dpr;
      const sh = state.sprite.height * state.zoom * dpr;
      const centerX = cw / 2 + state.panX * dpr;
      const centerY = ch / 2 + state.panY * dpr;

      const rightCanvas =
        state.relight.enabled && state.preparedLighting ? state.relightCanvas : state.normalCanvas;
      const rightLabel =
        state.relight.enabled && state.preparedLighting ? "RELIGHT PREVIEW" : "NORMAL MAP";
      const activeRelightRegion =
        state.relight.enabled && state.preparedLighting ? state.preparedRegion : null;

      els.splitHandle.classList.add("hidden");

      const getRegionScreenRect = (region, x, y, w, h) => {
        if (!region || !state.sprite) return null;
        const scaleX = w / state.sprite.width;
        const scaleY = h / state.sprite.height;
        return {
          x: x + region.x * scaleX,
          y: y + region.y * scaleY,
          w: region.width * scaleX,
          h: region.height * scaleY,
        };
      };

      const getViewportAnchoredBorderRect = () => {
        const previewRect = getRelightPreviewViewportRect(rect.width, rect.height);
        return {
          x: previewRect.x * dpr,
          y: previewRect.y * dpr,
          w: previewRect.width * dpr,
          h: previewRect.height * dpr,
        };
      };

      const drawFramedSprite = (imgCanvas, x, y, w, h, label, regionRect = null, isRelight = false) => {
        const visX = Math.max(0, x);
        const visY = Math.max(0, y);
        const visW = Math.min(cw, x + w) - visX;
        const visH = Math.min(ch, y + h) - visY;
        const liveBorderRect = isRelight ? getViewportAnchoredBorderRect() : null;
        const clipRect = liveBorderRect || regionRect;

        if (visW > 0 && visH > 0) {
          if (clipRect) {
            const rVisX = Math.max(visX, clipRect.x);
            const rVisY = Math.max(visY, clipRect.y);
            const rVisW = Math.min(visX + visW, clipRect.x + clipRect.w) - rVisX;
            const rVisH = Math.min(visY + visH, clipRect.y + clipRect.h) - rVisY;

            if (rVisW > 0 && rVisH > 0) {
              drawCheckerboard(mainCtx, rVisX, rVisY, rVisW, rVisH, dpr);
              mainCtx.save();
              mainCtx.beginPath();
              mainCtx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
              mainCtx.clip();
              drawCulledImage(mainCtx, imgCanvas, x, y, w, h, cw, ch);
              mainCtx.restore();
            }
          } else {
            drawCheckerboard(mainCtx, visX, visY, visW, visH, dpr);
            drawCulledImage(mainCtx, imgCanvas, x, y, w, h, cw, ch);
          }

          if (clipRect) {
            mainCtx.save();
            mainCtx.beginPath();
            mainCtx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
            mainCtx.clip();
            drawPixelGrid(mainCtx, x, y, w, h, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
            mainCtx.restore();
          } else {
            drawPixelGrid(mainCtx, x, y, w, h, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
          }
        }

        // Crisp 1px frame border
        mainCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        mainCtx.lineWidth = Math.max(1, dpr);
        mainCtx.strokeRect(x, y, w, h);

        // White border tracks the viewport frame during drag and stays inside the viewport
        const borderRect = liveBorderRect || regionRect;
        if (borderRect) {
          mainCtx.save();
          mainCtx.strokeStyle = "#ffffff";
          mainCtx.lineWidth = Math.max(1.5, 1.5 * dpr);
          mainCtx.strokeRect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
          mainCtx.restore();
        }

        // Corner label pill
        if (label) {
          const padX = 6 * dpr;
          const padY = 3 * dpr;
          mainCtx.font = `${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
          const textW = mainCtx.measureText(label).width;
          const tagH = 18 * dpr;
          const tagX = Math.max(6 * dpr, x + 6 * dpr);
          const tagY = Math.max(6 * dpr, y + 6 * dpr);
          if (tagX < x + w - 12 * dpr && tagY < y + h - 12 * dpr) {
            mainCtx.fillStyle = "rgba(15, 18, 26, 0.82)";
            mainCtx.fillRect(tagX, tagY, textW + padX * 2, tagH);
            mainCtx.fillStyle = "#cbd5e1";
            mainCtx.fillText(label, tagX + padX, tagY + tagH - padY - 2 * dpr);
          }
        }
      };

      if (state.viewMode === "side-by-side") {
        const gap = Math.round(24 * dpr);
        const totalW = sw * 2 + gap;
        const leftX = Math.round(centerX - totalW / 2);
        const rightX = leftX + sw + gap;
        const topY = Math.round(centerY - sh / 2);
        const isRelightActive = Boolean(state.relight.enabled && state.preparedLighting);
        const rightRegionRect = isRelightActive
          ? getRegionScreenRect(activeRelightRegion, rightX, topY, sw, sh)
          : null;

        drawFramedSprite(state.sourceCanvas, leftX, topY, sw, sh, "ALBEDO");
        drawFramedSprite(
          state.normal ? rightCanvas : null,
          rightX,
          topY,
          sw,
          sh,
          rightLabel,
          rightRegionRect,
          isRelightActive
        );
      } else if (state.viewMode === "split") {
        const x = Math.round(centerX - sw / 2);
        const y = Math.round(centerY - sh / 2);
        const visX = Math.max(0, x);
        const visY = Math.max(0, y);
        const visW = Math.min(cw, x + sw) - visX;
        const visH = Math.min(ch, y + sh) - visY;
        const isRelightActive = Boolean(state.relight.enabled && state.preparedLighting);
        const regionRect = getRegionScreenRect(activeRelightRegion, x, y, sw, sh);
        const borderRect = isRelightActive
          ? getViewportAnchoredBorderRect() || regionRect
          : regionRect;

        if (visW > 0 && visH > 0) {
          if (borderRect) {
            const rVisX = Math.max(visX, borderRect.x);
            const rVisY = Math.max(visY, borderRect.y);
            const rVisW = Math.min(visX + visW, borderRect.x + borderRect.w) - rVisX;
            const rVisH = Math.min(visY + visH, borderRect.y + borderRect.h) - rVisY;
            if (rVisW > 0 && rVisH > 0) {
              drawCheckerboard(mainCtx, rVisX, rVisY, rVisW, rVisH, dpr);
            }
          } else {
            drawCheckerboard(mainCtx, visX, visY, visW, visH, dpr);
          }
        }

        const splitX = Math.round(cw * state.splitRatio);

        // Left side of viewport: Source Albedo
        mainCtx.save();
        mainCtx.beginPath();
        mainCtx.rect(0, 0, splitX, ch);
        mainCtx.clip();
        drawCulledImage(mainCtx, state.sourceCanvas, x, y, sw, sh, cw, ch);
        mainCtx.restore();

        // Right side of viewport: Normal or Relight
        if (state.normal && rightCanvas.width > 0) {
          mainCtx.save();
          mainCtx.beginPath();
          mainCtx.rect(splitX, 0, cw - splitX, ch);
          if (borderRect) {
            mainCtx.clip();
            mainCtx.beginPath();
            mainCtx.rect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
            mainCtx.clip();
          } else {
            mainCtx.clip();
          }
          drawCulledImage(mainCtx, rightCanvas, x, y, sw, sh, cw, ch);
          mainCtx.restore();
        }

        drawPixelGrid(mainCtx, x, y, sw, sh, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
        mainCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        mainCtx.lineWidth = Math.max(1, dpr);
        mainCtx.strokeRect(x, y, sw, sh);

        if (borderRect) {
          mainCtx.save();
          mainCtx.strokeStyle = "#ffffff";
          mainCtx.lineWidth = Math.max(1.5, 1.5 * dpr);
          mainCtx.strokeRect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
          mainCtx.restore();
        }

        // Position DOM split handle overlay relative to the viewport
        const cssX = splitX / dpr;
        els.splitHandle.style.left = `${cssX}px`;
        els.splitHandle.classList.remove("hidden");
      } else if (state.viewMode === "overlay") {
        const x = Math.round(centerX - sw / 2);
        const y = Math.round(centerY - sh / 2);
        const visX = Math.max(0, x);
        const visY = Math.max(0, y);
        const visW = Math.min(cw, x + sw) - visX;
        const visH = Math.min(ch, y + sh) - visY;
        const isRelightActive = Boolean(state.relight.enabled && state.preparedLighting);
        const regionRect = getRegionScreenRect(activeRelightRegion, x, y, sw, sh);
        const borderRect = isRelightActive
          ? getViewportAnchoredBorderRect() || regionRect
          : regionRect;

        if (visW > 0 && visH > 0) {
          drawCheckerboard(mainCtx, visX, visY, visW, visH, dpr);
        }

        // Draw Albedo base at full opacity (viewport-culled)
        drawCulledImage(mainCtx, state.sourceCanvas, x, y, sw, sh, cw, ch);

        // Blend Normal (or Relight) over Albedo at user-controlled opacity
        if (state.normal && state.overlayOpacity > 0) {
          mainCtx.save();
          mainCtx.globalAlpha = Math.max(0, Math.min(1, state.overlayOpacity));
          if (borderRect) {
            mainCtx.beginPath();
            mainCtx.rect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
            mainCtx.clip();
          }
          drawCulledImage(mainCtx, rightCanvas, x, y, sw, sh, cw, ch);
          mainCtx.restore();
        }

        drawPixelGrid(mainCtx, x, y, sw, sh, state.sprite.width, state.sprite.height, state.zoom, cw, ch);
        mainCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        mainCtx.lineWidth = Math.max(1, dpr);
        mainCtx.strokeRect(x, y, sw, sh);

        if (borderRect) {
          mainCtx.save();
          mainCtx.strokeStyle = "#ffffff";
          mainCtx.lineWidth = Math.max(1.5, 1.5 * dpr);
          mainCtx.strokeRect(borderRect.x, borderRect.y, borderRect.w, borderRect.h);
          mainCtx.restore();
        }

        // Corner status badge showing current blend percentage
        const pct = Math.round(state.overlayOpacity * 100);
        const labelText = `OVERLAY (${pct}% ${rightLabel})`;
        const padX = 6 * dpr;
        const padY = 3 * dpr;
        mainCtx.font = `${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
        const textW = mainCtx.measureText(labelText).width;
        const tagH = 18 * dpr;
        const tagX = Math.max(6 * dpr, x + 6 * dpr);
        const tagY = Math.max(6 * dpr, y + 6 * dpr);
        if (tagX < x + sw - 12 * dpr && tagY < y + sh - 12 * dpr) {
          mainCtx.fillStyle = "rgba(15, 18, 26, 0.82)";
          mainCtx.fillRect(tagX, tagY, textW + padX * 2, tagH);
          mainCtx.fillStyle = "#cbd5e1";
          mainCtx.fillText(labelText, tagX + padX, tagY + tagH - padY - 2 * dpr);
        }
      } else if (state.viewMode === "normal") {
        const x = Math.round(centerX - sw / 2);
        const y = Math.round(centerY - sh / 2);
        const isRelightActive = Boolean(state.relight.enabled && state.preparedLighting);
        const regionRect = isRelightActive
          ? getRegionScreenRect(activeRelightRegion, x, y, sw, sh)
          : null;
        drawFramedSprite(
          state.normal ? rightCanvas : null,
          x,
          y,
          sw,
          sh,
          rightLabel,
          regionRect,
          isRelightActive
        );
      } else if (state.viewMode === "source") {
        const x = Math.round(centerX - sw / 2);
        const y = Math.round(centerY - sh / 2);
        drawFramedSprite(state.sourceCanvas, x, y, sw, sh, "ALBEDO");
      }

      mainCtx.restore();
    }

    /**
     * Coalesce canvas viewport redraws onto requestAnimationFrame.
     */
    function requestViewportRender() {
      if (state.renderQueued) return;
      state.renderQueued = true;
      requestAnimationFrame(() => {
        state.renderQueued = false;
        renderViewport();
      });
    }

    /**
     * Synchronize UI slider/checkbox states from state.options.
     */
    function syncControlsFromState() {
      els.presetSelect.value = state.options.preset;

      els.sliderShapeStrength.value = state.options.shapeStrength;
      els.valShapeStrength.textContent = state.options.shapeStrength;

      els.sliderNormalStrength.value = state.options.normalStrength;
      els.valNormalStrength.textContent = state.options.normalStrength;

      els.sliderSmoothing.value = state.options.smoothing;
      els.valSmoothing.textContent = state.options.smoothing;

      els.sliderFacets.value = state.options.facets;
      els.valFacets.textContent = state.options.facets;

      els.sliderPaintedLightAngle.value = state.options.paintedLightAngle;
      els.valPaintedLightAngle.textContent = `${state.options.paintedLightAngle}°`;

      els.sliderPaintedLightInfluence.value = state.options.paintedLightInfluence;
      els.valPaintedLightInfluence.textContent = state.options.paintedLightInfluence;

      els.toggleMergeOutlines.checked = state.options.mergeOutlines;
      els.toggleInvertY.checked = state.options.invertY;

      els.toggleRelight.checked = state.relight.enabled;
      els.relightControls.classList.toggle("opacity-45", !state.relight.enabled);
      els.relightControls.classList.toggle("pointer-events-none", !state.relight.enabled);
      els.sliderRelightAngle.value = state.relight.angle;
      els.valRelightAngle.textContent = `${state.relight.angle}°`;
      els.sliderRelightHeight.value = state.relight.height;
      els.valRelightHeight.textContent = state.relight.height;
      els.sliderRelightBrightness.value = state.relight.brightness;
      els.valRelightBrightness.textContent = state.relight.brightness;
      els.sliderRelightAmbient.value = state.relight.ambient;
      els.valRelightAmbient.textContent = state.relight.ambient;

      const overlayOpacity = Math.round(state.overlayOpacity * 100);
      els.sliderOverlayOpacity.value = overlayOpacity;
      els.valOverlayOpacity.textContent = `${overlayOpacity}%`;
      refreshPresetJson();
    }

    function getPresetData() {
      return {
        format: "xprite-lighter-preset",
        version: 1,
        options: { ...state.options },
        relight: {
          enabled: state.relight.enabled,
          angle: state.relight.angle,
          height: state.relight.height,
          brightness: state.relight.brightness,
          ambient: state.relight.ambient,
        },
        overlayOpacity: Math.round(state.overlayOpacity * 100),
      };
    }

    function refreshPresetJson() {
      els.presetJson.value = JSON.stringify(getPresetData(), null, 2);
    }

    function validatePresetData(data) {
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Preset must be a JSON object.");
      }
      if (data.format !== "xprite-lighter-preset" || data.version !== 1) {
        throw new Error("Unsupported preset format or version.");
      }

      const validateNumber = (value, slider, name) => {
        if (typeof value !== "number" || !Number.isFinite(value)) {
          throw new Error(`${name} must be a finite number.`);
        }
        const min = Number(slider.min);
        const max = Number(slider.max);
        const step = Number(slider.step) || 1;
        const stepPosition = (value - min) / step;
        if (
          value < min ||
          value > max ||
          Math.abs(stepPosition - Math.round(stepPosition)) > 1e-8
        ) {
          throw new Error(`${name} must be between ${min} and ${max} in steps of ${step}.`);
        }
        return value;
      };
      const validateBoolean = (value, name) => {
        if (typeof value !== "boolean") {
          throw new Error(`${name} must be true or false.`);
        }
        return value;
      };

      const options = data.options;
      if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new Error("Preset options are missing or invalid.");
      }
      const presetValues = Array.from(els.presetSelect.options, (option) => option.value);
      if (!presetValues.includes(options.preset)) {
        throw new Error(`Unknown surface preset: ${options.preset}`);
      }
      const validatedOptions = {
        preset: options.preset,
        shapeStrength: validateNumber(options.shapeStrength, els.sliderShapeStrength, "shapeStrength"),
        normalStrength: validateNumber(options.normalStrength, els.sliderNormalStrength, "normalStrength"),
        smoothing: validateNumber(options.smoothing, els.sliderSmoothing, "smoothing"),
        facets: validateNumber(options.facets, els.sliderFacets, "facets"),
        paintedLightAngle: validateNumber(
          options.paintedLightAngle,
          els.sliderPaintedLightAngle,
          "paintedLightAngle"
        ),
        paintedLightInfluence: validateNumber(
          options.paintedLightInfluence,
          els.sliderPaintedLightInfluence,
          "paintedLightInfluence"
        ),
        mergeOutlines: validateBoolean(options.mergeOutlines, "mergeOutlines"),
        invertY: validateBoolean(options.invertY, "invertY"),
      };

      const relight = data.relight;
      if (!relight || typeof relight !== "object" || Array.isArray(relight)) {
        throw new Error("Preset relight settings are missing or invalid.");
      }
      const validatedRelight = {
        enabled: validateBoolean(relight.enabled, "relight.enabled"),
        angle: validateNumber(relight.angle, els.sliderRelightAngle, "relight.angle"),
        height: validateNumber(relight.height, els.sliderRelightHeight, "relight.height"),
        brightness: validateNumber(
          relight.brightness,
          els.sliderRelightBrightness,
          "relight.brightness"
        ),
        ambient: validateNumber(relight.ambient, els.sliderRelightAmbient, "relight.ambient"),
      };
      const overlayOpacity = validateNumber(
        data.overlayOpacity,
        els.sliderOverlayOpacity,
        "overlayOpacity"
      );

      return { options: validatedOptions, relight: validatedRelight, overlayOpacity };
    }

    function applyPresetJson(jsonText) {
      const data = validatePresetData(JSON.parse(jsonText));
      state.options = data.options;
      state.relight = { ...DEFAULT_RELIGHT, ...data.relight, pointerPos: null };
      state.overlayOpacity = data.overlayOpacity / 100;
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

    function reportPersistenceError(action, err) {
      if (persistenceWarningShown) return;
      persistenceWarningShown = true;
      showError(`${action}: ${err?.message || err}`);
    }

    function readPersistedAppState() {
      const serialized = window.localStorage.getItem(PERSISTED_STATE_KEY);
      if (!serialized) return null;
      const saved = JSON.parse(serialized);
      if (!saved || typeof saved !== "object" || saved.version !== 1) {
        throw new Error("Saved application settings have an unsupported format.");
      }

      const settings = validatePresetData(saved.settings);
      const viewModes = ["side-by-side", "split", "overlay", "normal", "source"];
      const finite = (value) => typeof value === "number" && Number.isFinite(value);
      if (!Number.isInteger(saved.fps) || saved.fps < 1 || saved.fps > 60) {
        throw new Error("Saved FPS setting is invalid.");
      }
      if (!viewModes.includes(saved.viewMode)) {
        throw new Error("Saved viewport mode is invalid.");
      }
      if (!finite(saved.splitRatio) || saved.splitRatio < 0.02 || saved.splitRatio > 0.98) {
        throw new Error("Saved split position is invalid.");
      }
      if (!finite(saved.zoom) || saved.zoom < 0.05 || saved.zoom > 64) {
        throw new Error("Saved zoom level is invalid.");
      }
      if (!finite(saved.panX) || !finite(saved.panY)) {
        throw new Error("Saved viewport position is invalid.");
      }
      if (typeof saved.roiMode !== "boolean" || typeof saved.showGrid !== "boolean") {
        throw new Error("Saved viewport settings are invalid.");
      }
      if (!Number.isInteger(saved.activeFrameIndex) || saved.activeFrameIndex < 0) {
        throw new Error("Saved animation frame is invalid.");
      }

      let relightPointerPos = null;
      if (saved.relightPointerPos !== null && saved.relightPointerPos !== undefined) {
        const { x, y } = saved.relightPointerPos;
        if (!finite(x) || !finite(y) || x < 0 || y < 0) {
          throw new Error("Saved relight position is invalid.");
        }
        relightPointerPos = { x, y };
      }

      return {
        settings,
        fps: saved.fps,
        viewMode: saved.viewMode,
        splitRatio: saved.splitRatio,
        zoom: saved.zoom,
        panX: saved.panX,
        panY: saved.panY,
        roiMode: saved.roiMode,
        showGrid: saved.showGrid,
        activeFrameIndex: saved.activeFrameIndex,
        relightPointerPos,
        presetDraft: typeof saved.presetDraft === "string" ? saved.presetDraft : null,
      };
    }

    function applyPersistedAppState(saved) {
      state.options = saved.settings.options;
      state.relight = { ...DEFAULT_RELIGHT, ...saved.settings.relight, pointerPos: null };
      state.overlayOpacity = saved.settings.overlayOpacity / 100;
      state.fps = saved.fps;
      state.viewMode = saved.viewMode;
      state.splitRatio = saved.splitRatio;
      state.roiMode = saved.roiMode;
      state.showGrid = saved.showGrid;

      syncControlsFromState();
      els.fpsInput.value = String(state.fps);
      updateViewModeControls();
      updateRoiToggleUI();
      updateGridToggleUI();
      if (saved.presetDraft !== null) {
        els.presetJson.value = saved.presetDraft;
      }
    }

    function savePersistedAppState() {
      const saved = {
        version: 1,
        settings: getPresetData(),
        fps: state.fps,
        viewMode: state.viewMode,
        splitRatio: state.splitRatio,
        zoom: state.zoom,
        panX: state.panX,
        panY: state.panY,
        roiMode: state.roiMode,
        showGrid: state.showGrid,
        activeFrameIndex: state.activeFrameIndex,
        relightPointerPos: state.relight.pointerPos,
        presetDraft: els.presetJson.value,
      };
      try {
        window.localStorage.setItem(PERSISTED_STATE_KEY, JSON.stringify(saved));
      } catch (err) {
        reportPersistenceError("Could not save application settings", err);
      }
    }

    function schedulePersistedStateSave() {
      if (persistenceSaveTimer !== null) {
        window.clearTimeout(persistenceSaveTimer);
      }
      persistenceSaveTimer = window.setTimeout(() => {
        persistenceSaveTimer = null;
        savePersistedAppState();
      }, 300);
    }

    window.addEventListener("pagehide", savePersistedAppState);

    function openPersistenceDatabase() {
      if (!window.indexedDB) {
        return Promise.reject(new Error("This browser does not support IndexedDB."));
      }
      if (!persistenceDbPromise) {
        persistenceDbPromise = new Promise((resolve, reject) => {
          const request = window.indexedDB.open(PERSISTENCE_DB_NAME, PERSISTENCE_DB_VERSION);
          request.onupgradeneeded = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains("app")) {
              database.createObjectStore("app");
            }
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error || new Error("Could not open IndexedDB."));
        }).catch((err) => {
          persistenceDbPromise = null;
          throw err;
        });
      }
      return persistenceDbPromise;
    }

    async function readPersistedFrames() {
      const database = await openPersistenceDatabase();
      const saved = await new Promise((resolve, reject) => {
        const transaction = database.transaction("app", "readonly");
        const request = transaction.objectStore("app").get("frames");
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error || new Error("Could not read saved images."));
      });
      if (!saved) return null;
      if (saved.version !== 1 || !Array.isArray(saved.frames)) {
        throw new Error("Saved images have an unsupported format.");
      }

      return saved.frames.map((frame) => {
        const { width, height, data, baseName } = frame || {};
        const expectedLength = width * height * 4;
        if (
          !Number.isSafeInteger(width) ||
          width <= 0 ||
          !Number.isSafeInteger(height) ||
          height <= 0 ||
          !Number.isSafeInteger(expectedLength) ||
          !ArrayBuffer.isView(data) ||
          data.BYTES_PER_ELEMENT !== 1 ||
          data.length !== expectedLength ||
          typeof baseName !== "string"
        ) {
          throw new Error("A saved image frame is invalid.");
        }
        return {
          sprite: { width, height, data: new Uint8ClampedArray(data) },
          baseName,
          fileHandle: null,
        };
      });
    }

    async function writePersistedFrames(frames) {
      const database = await openPersistenceDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction("app", "readwrite");
        transaction.objectStore("app").put({ version: 1, frames }, "frames");
        transaction.oncomplete = resolve;
        transaction.onerror = () =>
          reject(transaction.error || new Error("Could not save image frames."));
        transaction.onabort = () =>
          reject(transaction.error || new Error("Saving image frames was interrupted."));
      });
    }

    function persistFramesToDatabase() {
      const frames = state.frames.map((frame) => ({
        width: frame.sprite.width,
        height: frame.sprite.height,
        data: frame.sprite.data,
        baseName: frame.baseName,
      }));
      framePersistenceQueue = framePersistenceQueue
        .then(() => writePersistedFrames(frames))
        .catch((err) => reportPersistenceError("Could not save image frames", err));
    }

    // Bind Parameter Sliders & Toggles
    function bindSlider(sliderEl, valueEl, key, suffix = "") {
      sliderEl.addEventListener("input", () => {
        const val = Number(sliderEl.value);
        state.options[key] = val;
        valueEl.textContent = `${val}${suffix}`;
        invalidateAllFrames();
        scheduleRecompute(false, false, 500);
      });
      const commitImmediate = () => {
        const val = Number(sliderEl.value);
        state.options[key] = val;
        valueEl.textContent = `${val}${suffix}`;
        invalidateAllFrames();
        scheduleRecompute(true);
      };
      sliderEl.addEventListener("change", commitImmediate);
      sliderEl.addEventListener("pointerup", commitImmediate);
      enableSliderWheel(sliderEl, () => {
        invalidateAllFrames();
        scheduleRecompute(true);
      });
      enableValueDoubleClickEdit(sliderEl, valueEl, suffix, (clamped) => {
        state.options[key] = clamped;
        invalidateAllFrames();
        scheduleRecompute(true);
      });
    }

    /**
     * Allow double-clicking a slider's readout label to type a number directly,
     * clamping to the slider's min/max and step bounds.
     */
    function enableValueDoubleClickEdit(sliderEl, valueEl, suffix, onCommit) {
      valueEl.title = "Double-click to type a value";
      valueEl.classList.add("cursor-pointer", "hover:underline", "decoration-dotted");

      valueEl.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        if (valueEl.dataset.editing === "true") return;
        valueEl.dataset.editing = "true";

        const min = Number(sliderEl.min);
        const max = Number(sliderEl.max);
        const step = Number(sliderEl.step) || 1;
        const currentVal = Number(sliderEl.value);

        const input = document.createElement("input");
        input.type = "number";
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(currentVal);
        input.className =
          "w-16 px-1.5 py-0.5 rounded bg-slate-950 border border-indigo-500 text-xs font-mono text-indigo-200 focus:outline-none text-right";

        const originalText = valueEl.textContent;
        valueEl.textContent = "";
        valueEl.appendChild(input);
        input.focus();
        input.select();

        let committed = false;
        const finish = (apply) => {
          if (committed) return;
          committed = true;
          delete valueEl.dataset.editing;

          let finalVal = currentVal;
          if (apply) {
            const parsed = parseFloat(input.value);
            if (!Number.isNaN(parsed)) {
              const clamped = Math.min(max, Math.max(min, parsed));
              const stepped = min + Math.round((clamped - min) / step) * step;
              finalVal = Math.min(max, Math.max(min, Number(stepped.toFixed(6))));
            }
          }

          sliderEl.value = String(finalVal);
          valueEl.textContent = apply ? `${finalVal}${suffix}` : originalText;
          if (apply) {
            onCommit(finalVal);
            refreshPresetJson();
            schedulePersistedStateSave();
          }
        };

        input.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            finish(true);
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            finish(false);
          }
        });

        input.addEventListener("blur", () => finish(true));
      });
    }

    bindSlider(els.sliderShapeStrength, els.valShapeStrength, "shapeStrength");
    bindSlider(els.sliderNormalStrength, els.valNormalStrength, "normalStrength");
    bindSlider(els.sliderSmoothing, els.valSmoothing, "smoothing");
    bindSlider(els.sliderFacets, els.valFacets, "facets");
    bindSlider(els.sliderPaintedLightAngle, els.valPaintedLightAngle, "paintedLightAngle", "°");
    bindSlider(els.sliderPaintedLightInfluence, els.valPaintedLightInfluence, "paintedLightInfluence");

    els.presetSelect.addEventListener("change", () => {
      state.options.preset = els.presetSelect.value;
      invalidateAllFrames();
      scheduleRecompute(true);
    });

    els.toggleMergeOutlines.addEventListener("change", () => {
      state.options.mergeOutlines = els.toggleMergeOutlines.checked;
      invalidateAllFrames();
      scheduleRecompute(true);
    });

    els.toggleInvertY.addEventListener("change", () => {
      state.options.invertY = els.toggleInvertY.checked;
      invalidateAllFrames();
      scheduleRecompute(true);
    });

    const refreshPresetFromControl = (e) => {
      if (
        e.target.matches(
          ".studio-slider, #preset-select, #toggle-mergeOutlines, #toggle-invertY, #toggle-relight"
        )
      ) {
        refreshPresetJson();
        schedulePersistedStateSave();
      }
    };
    document.addEventListener("input", refreshPresetFromControl);
    document.addEventListener("change", refreshPresetFromControl);

    function openPresetModal() {
      els.presetModal.classList.remove("hidden");
      els.presetModal.setAttribute("aria-hidden", "false");
      els.presetJson.focus();
    }

    function closePresetModal() {
      els.presetModal.classList.add("hidden");
      els.presetModal.setAttribute("aria-hidden", "true");
      els.presetOpenBtn.focus();
    }

    function showPresetError(message) {
      els.presetError.textContent = message;
      els.presetError.classList.remove("hidden");
    }

    function hidePresetError() {
      els.presetError.textContent = "";
      els.presetError.classList.add("hidden");
    }

    els.presetOpenBtn.addEventListener("click", openPresetModal);
    els.presetCloseBtn.addEventListener("click", closePresetModal);
    els.presetModal.addEventListener("click", (e) => {
      if (e.target === els.presetModal) closePresetModal();
    });
    els.presetJson.addEventListener("input", () => {
      hidePresetError();
      schedulePersistedStateSave();
    });

    els.presetDownloadBtn.addEventListener("click", () => {
      try {
        const preset = validatePresetData(JSON.parse(els.presetJson.value));
        const json = JSON.stringify(
          { format: "xprite-lighter-preset", version: 1, ...preset },
          null,
          2
        );
        triggerBlobDownload(
          new Blob([json], { type: "application/json" }),
          "xprite-lighter-preset.json"
        );
      } catch (err) {
        showPresetError(`Could not download preset: ${err?.message || err}`);
      }
    });

    els.presetLoadBtn.addEventListener("click", () => {
      els.presetFileInput.click();
    });

    els.presetFileInput.addEventListener("change", async () => {
      const [file] = els.presetFileInput.files || [];
      if (!file) return;
      try {
        const jsonText = await file.text();
        const preset = validatePresetData(JSON.parse(jsonText));
        els.presetJson.value = JSON.stringify(
          { format: "xprite-lighter-preset", version: 1, ...preset },
          null,
          2
        );
        schedulePersistedStateSave();
        hidePresetError();
        hideError();
      } catch (err) {
        showPresetError(`Could not load preset: ${err?.message || err}`);
      } finally {
        els.presetFileInput.value = "";
      }
    });

    els.presetApplyBtn.addEventListener("click", () => {
      try {
        applyPresetJson(els.presetJson.value);
        hidePresetError();
        closePresetModal();
      } catch (err) {
        showPresetError(`Could not apply preset: ${err?.message || err}`);
      }
    });

    els.autoEstimateBtn.addEventListener("click", () => {
      if (!state.lighterLoaded || !state.sprite) return;
      try {
        const detected = detectPaintedLightAngle();
        if (detected !== null) {
          state.options.paintedLightAngle = detected;
          els.metaEstLight.textContent = `Est. Light: ${detected}°`;
          syncControlsFromState();
          invalidateAllFrames();
          scheduleRecompute(true);
          schedulePersistedStateSave();
        } else {
          els.metaEstLight.textContent = "Est. Light: None detected";
          els.computeBadge.textContent = "No clear light direction found";
          els.computeBadge.className =
            "px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-amber-300";
        }
      } catch (err) {
        showError(`Light estimation error: ${err?.message || err}`);
      }
    });

    els.resetDefaultsBtn.addEventListener("click", () => {
      state.options = { ...DEFAULT_OPTIONS };
      syncControlsFromState();
      invalidateAllFrames();
      scheduleRecompute(true);
      schedulePersistedStateSave();
    });
    // File Input, Sample Button, Download Dropdown, and Drag & Drop
    els.fileInput.addEventListener("click", async (e) => {
      if (typeof window.showOpenFilePicker !== "function") return;
      e.preventDefault();
      try {
        const handles = await window.showOpenFilePicker({
          multiple: true,
          types: [
            {
              description: "Images",
              accept: {
                "image/*": [".png", ".webp", ".jpg", ".jpeg", ".gif", ".bmp"],
              },
            },
          ],
        });
        if (!handles || handles.length === 0) return;
        const entries = await Promise.all(
          handles.map(async (handle) => ({
            file: await handle.getFile(),
            fileHandle: handle,
          }))
        );
        await loadImageFiles(entries);
      } catch (err) {
        if (err?.name !== "AbortError") {
          showError(`Could not open file(s): ${err?.message || err}`);
        }
      }
    });

    els.fileInput.addEventListener("change", (e) => {
      const files = e.target.files;
      if (files && files.length > 0) loadImageFiles(files);
      els.fileInput.value = "";
    });

    els.sampleBtn.addEventListener("click", () => {
      setSprite(createSampleSprite(), { fileHandle: null, baseName: "sample_sprite" });
    });

    els.sampleAnimBtn.addEventListener("click", () => {
      setFrames(createSampleAnimationFrames());
    });

    // Download Dropdown Menu Toggle & Selection
    function closeDownloadMenu() {
      els.downloadMenu.classList.add("hidden");
      els.downloadBtn.setAttribute("aria-expanded", "false");
    }

    els.downloadBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (els.downloadBtn.disabled) return;
      const isHidden = els.downloadMenu.classList.contains("hidden");
      els.downloadMenu.classList.toggle("hidden", !isHidden);
      els.downloadBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
    });

    document.querySelectorAll(".download-option-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const mode = btn.dataset.exportMode || "current";
        closeDownloadMenu();
        await exportNormalMaps(mode);
      });
    });

    document.addEventListener("click", (e) => {
      if (!els.downloadDropdown.contains(e.target)) {
        closeDownloadMenu();
      }
    });

    // Animation Timeline Controls (Play/Pause, FPS, Spacebar Shortcut)
    els.playPauseBtn.addEventListener("click", () => {
      if (state.isPlaying) {
        stopPlayback();
      } else {
        startPlayback();
      }
    });

    els.fpsInput.addEventListener("input", () => {
      const parsed = parseInt(els.fpsInput.value, 10);
      if (!Number.isNaN(parsed)) {
        state.fps = Math.max(1, Math.min(60, parsed));
        if (state.isPlaying) {
          restartPlaybackInterval();
        }
        schedulePersistedStateSave();
      }
    });

    els.fpsInput.addEventListener("change", () => {
      const parsed = parseInt(els.fpsInput.value, 10);
      const clamped = Number.isNaN(parsed) ? 12 : Math.max(1, Math.min(60, parsed));
      state.fps = clamped;
      els.fpsInput.value = String(clamped);
      if (state.isPlaying) {
        restartPlaybackInterval();
      }
      schedulePersistedStateSave();
    });

    document.addEventListener("keydown", (e) => {
      if (e.code === "Escape") {
        closeDownloadMenu();
        if (!els.presetModal.classList.contains("hidden")) {
          closePresetModal();
        }
        return;
      }
      const tag = document.activeElement?.tagName;
      const isTyping = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
      if (isTyping) return;

      if (e.code === "Space" && state.frames.length > 1) {
        e.preventDefault();
        if (state.isPlaying) {
          stopPlayback();
        } else {
          startPlayback();
        }
      } else if (e.code === "ArrowLeft" && state.frames.length > 1) {
        e.preventDefault();
        if (state.isPlaying) stopPlayback();
        selectFrame(state.activeFrameIndex - 1);
      } else if (e.code === "ArrowRight" && state.frames.length > 1) {
        e.preventDefault();
        if (state.isPlaying) stopPlayback();
        selectFrame(state.activeFrameIndex + 1);
      }
    });

    let dragCounter = 0;
    els.dropZone.addEventListener("dragenter", (e) => {
      e.preventDefault();
      dragCounter++;
      els.dropOverlay.classList.remove("hidden");
    });

    els.dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
    });

    els.dropZone.addEventListener("dragleave", () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) {
        els.dropOverlay.classList.add("hidden");
      }
    });

    els.dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dragCounter = 0;
      els.dropOverlay.classList.add("hidden");
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) loadImageFiles(files);
    });

    // Bind Relight Controls
    els.toggleRelight.addEventListener("change", () => {
      state.relight.enabled = els.toggleRelight.checked;
      if (state.relight.enabled) {
        els.relightControls.classList.remove("opacity-45", "pointer-events-none");
        scheduleRecompute(true);
      } else {
        els.relightControls.classList.add("opacity-45", "pointer-events-none");
        state.preparedLighting = null;
        state.preparedRegion = null;
        requestViewportRender();
      }
    });

    els.sliderRelightAngle.addEventListener("input", () => {
      const val = Number(els.sliderRelightAngle.value);
      state.relight.angle = val;
      state.relight.pointerPos = null;
      els.valRelightAngle.textContent = `${val}°`;
      scheduleRelightRender();
    });
    enableSliderWheel(els.sliderRelightAngle);
    enableValueDoubleClickEdit(els.sliderRelightAngle, els.valRelightAngle, "°", (clamped) => {
      state.relight.angle = clamped;
      state.relight.pointerPos = null;
      scheduleRelightRender();
    });

    els.sliderRelightHeight.addEventListener("input", () => {
      const val = Number(els.sliderRelightHeight.value);
      state.relight.height = val;
      els.valRelightHeight.textContent = `${val}`;
      scheduleRelightRender();
    });
    enableSliderWheel(els.sliderRelightHeight);
    enableValueDoubleClickEdit(els.sliderRelightHeight, els.valRelightHeight, "", (clamped) => {
      state.relight.height = clamped;
      scheduleRelightRender();
    });

    els.sliderRelightBrightness.addEventListener("input", () => {
      const val = Number(els.sliderRelightBrightness.value);
      state.relight.brightness = val;
      els.valRelightBrightness.textContent = `${val}`;
      scheduleRelightRender();
    });
    enableSliderWheel(els.sliderRelightBrightness);
    enableValueDoubleClickEdit(els.sliderRelightBrightness, els.valRelightBrightness, "", (clamped) => {
      state.relight.brightness = clamped;
      scheduleRelightRender();
    });

    els.sliderRelightAmbient.addEventListener("input", () => {
      const val = Number(els.sliderRelightAmbient.value);
      state.relight.ambient = val;
      els.valRelightAmbient.textContent = `${val}`;
      scheduleRelightRender();
    });
    enableSliderWheel(els.sliderRelightAmbient);
    enableValueDoubleClickEdit(els.sliderRelightAmbient, els.valRelightAmbient, "", (clamped) => {
      state.relight.ambient = clamped;
      scheduleRelightRender();
    });

    // Overlay Opacity Slider
    els.sliderOverlayOpacity.addEventListener("input", () => {
      const val = Number(els.sliderOverlayOpacity.value);
      state.overlayOpacity = val / 100;
      els.valOverlayOpacity.textContent = `${val}%`;
      requestViewportRender();
    });
    enableSliderWheel(els.sliderOverlayOpacity);
    enableValueDoubleClickEdit(els.sliderOverlayOpacity, els.valOverlayOpacity, "%", (clamped) => {
      state.overlayOpacity = clamped / 100;
      requestViewportRender();
    });

    // View Mode & Zoom Preset Buttons
    function updateViewModeControls() {
      document.querySelectorAll(".view-mode-btn").forEach((btn) => {
        const isActive = btn.dataset.view === state.viewMode;
        btn.className = isActive
          ? "view-mode-btn px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-600 text-white transition"
          : "view-mode-btn px-2.5 py-1 rounded-md text-xs font-medium text-slate-400 hover:text-slate-200 transition";
      });
      const isOverlay = state.viewMode === "overlay";
      els.overlayControls.classList.toggle("hidden", !isOverlay);
      els.overlayControls.classList.toggle("flex", isOverlay);
    }

    document.querySelectorAll(".view-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.viewMode = btn.dataset.view;
        updateViewModeControls();
        requestViewportRender();
        schedulePersistedStateSave();
      });
    });

    els.roiToggleBtn.addEventListener("click", () => {
      state.roiMode = !state.roiMode;
      updateRoiToggleUI();
      scheduleRecompute(true);
      schedulePersistedStateSave();
    });

    els.fullGenBtn.addEventListener("click", () => {
      scheduleRecompute(true, true);
    });

    els.zoomFitBtn.addEventListener("click", fitToViewport);

    document.querySelectorAll(".zoom-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setZoom(Number(btn.dataset.zoom));
      });
    });

    function updateGridToggleUI() {
      els.gridToggleBtn.classList.toggle("border-indigo-500/60", state.showGrid);
      els.gridToggleBtn.classList.toggle("text-indigo-300", state.showGrid);
    }

    els.gridToggleBtn.addEventListener("click", () => {
      state.showGrid = !state.showGrid;
      updateGridToggleUI();
      renderViewport();
      schedulePersistedStateSave();
    });

    // Viewport Pan, Wheel Zoom, Split Wipe Drag, and Pixel Coordinate Readout
    els.viewportContainer.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });

    els.viewportContainer.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
        setZoom(state.zoom * factor, e.clientX, e.clientY);
      },
      { passive: false }
    );

    els.viewportContainer.addEventListener("pointerdown", (e) => {
      if (e.button === 2) {
        els.viewportContainer.setPointerCapture(e.pointerId);
        state.isRightDraggingLight = true;
        if (state.sprite && state.relight.enabled) {
          const rect = els.viewportContainer.getBoundingClientRect();
          const swCss = state.sprite.width * state.zoom;
          const shCss = state.sprite.height * state.zoom;
          const cx = rect.width / 2 + state.panX;
          const cy = rect.height / 2 + state.panY;
          const leftStart = cx - swCss / 2;
          const topStart = cy - shCss / 2;
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          if (mx >= leftStart && mx < leftStart + swCss && my >= topStart && my < topStart + shCss) {
            state.relight.pointerPos = {
              x: Math.floor((mx - leftStart) / state.zoom),
              y: Math.floor((my - topStart) / state.zoom),
            };
            scheduleRelightRender();
          }
        }
        return;
      }

      if (e.button !== 0) return;
      els.viewportContainer.setPointerCapture(e.pointerId);
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;

      // Check if clicking near split line in 'split' mode (relative to viewport)
      if (state.viewMode === "split" && state.sprite) {
        const rect = els.viewportContainer.getBoundingClientRect();
        const splitCssX = rect.width * state.splitRatio;
        const clickX = e.clientX - rect.left;
        if (Math.abs(clickX - splitCssX) <= 16) {
          state.isDraggingSplit = true;
          return;
        }
      }

      state.isPanning = true;
    });

    els.viewportContainer.addEventListener("pointermove", (e) => {
      const rect = els.viewportContainer.getBoundingClientRect();

      // Update pixel coordinates under cursor
      if (state.sprite) {
        const swCss = state.sprite.width * state.zoom;
        const shCss = state.sprite.height * state.zoom;
        const cx = rect.width / 2 + state.panX;
        const cy = rect.height / 2 + state.panY;

        let localX = null;
        let localY = null;

        if (state.viewMode === "side-by-side") {
          const gapCss = 24;
          const totalW = swCss * 2 + gapCss;
          const leftStart = cx - totalW / 2;
          const rightStart = leftStart + swCss + gapCss;
          const topStart = cy - shCss / 2;
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;

          if (my >= topStart && my < topStart + shCss) {
            if (mx >= leftStart && mx < leftStart + swCss) {
              localX = Math.floor((mx - leftStart) / state.zoom);
              localY = Math.floor((my - topStart) / state.zoom);
            } else if (mx >= rightStart && mx < rightStart + swCss) {
              localX = Math.floor((mx - rightStart) / state.zoom);
              localY = Math.floor((my - topStart) / state.zoom);
            }
          }
        } else {
          const leftStart = cx - swCss / 2;
          const topStart = cy - shCss / 2;
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          if (mx >= leftStart && mx < leftStart + swCss && my >= topStart && my < topStart + shCss) {
            localX = Math.floor((mx - leftStart) / state.zoom);
            localY = Math.floor((my - topStart) / state.zoom);
          }
        }

        if (localX !== null && localY !== null) {
          els.cursorReadout.textContent = `x: ${localX}, y: ${localY}`;
          const rightHeld = state.isRightDraggingLight || (e.buttons & 2) === 2;
          if (state.relight.enabled && rightHeld) {
            state.relight.pointerPos = { x: localX, y: localY };
            scheduleRelightRender();
          }
        } else {
          els.cursorReadout.textContent = "x: -, y: -";
        }
      }

      if (state.isRightDraggingLight) {
        return;
      }

      if (state.isDraggingSplit && state.sprite) {
        const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
        state.splitRatio = Math.max(0.02, Math.min(0.98, ratio));
        renderViewport();
        return;
      }

      if (state.isPanning) {
        state.panX += e.clientX - state.lastPointerX;
        state.panY += e.clientY - state.lastPointerY;
        state.lastPointerX = e.clientX;
        state.lastPointerY = e.clientY;
        requestViewportRender();
      }
    });

    const endPointerInteraction = (e) => {
      const wasPanning = state.isPanning;
      const wasDraggingSplit = state.isDraggingSplit;
      const wasRightDraggingLight = state.isRightDraggingLight;
      if (e.button === 2) {
        state.isRightDraggingLight = false;
      }
      if ((e.buttons & 2) === 0) {
        state.isRightDraggingLight = false;
      }
      state.isPanning = false;
      state.isDraggingSplit = false;
      if (els.viewportContainer.hasPointerCapture(e.pointerId)) {
        els.viewportContainer.releasePointerCapture(e.pointerId);
      }
      if (wasPanning) {
        if (state.roiMode && !state.normalIsFull) {
          scheduleRecompute(false);
        } else if (state.relight.enabled) {
          scheduleRelightRender();
        }
      }
      if (wasPanning || wasDraggingSplit || wasRightDraggingLight) {
        schedulePersistedStateSave();
      }
    };

    els.viewportContainer.addEventListener("pointerup", endPointerInteraction);
    els.viewportContainer.addEventListener("pointercancel", endPointerInteraction);
    els.viewportContainer.addEventListener("pointerleave", () => {
      state.isRightDraggingLight = false;
    });

    const resizeObserver = new ResizeObserver(() => {
      requestViewportRender();
    });
    resizeObserver.observe(els.viewportContainer);

    // Initialize Application
    async function initializeStudio() {
      updateGridToggleUI();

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
}
