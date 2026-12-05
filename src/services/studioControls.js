import { createSampleSprite, createSampleAnimationFrames } from "./sampleSprites.js";
import { DEFAULT_OPTIONS } from "../stores/studioState.js";

export function bindStudioControls({ state, els, actions }) {
  const {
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
  } = actions;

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
    ".studio-slider, #preset-select, #toggle-mergeOutlines, #toggle-invertY, #toggle-relight, #input-relightColor, #input-backgroundColor, #toggle-hideBackground"
    )
  ) {
    refreshPresetJson();
    schedulePersistedStateSave();
  }
};
document.addEventListener("input", refreshPresetFromControl);
document.addEventListener("change", refreshPresetFromControl);

function openPresetModal() {
  state.presetDialogOpen = true;
  els.presetJson.focus();
}

function closePresetModal() {
  state.presetDialogOpen = false;
  els.presetOpenBtn.focus();
}

function showPresetError(message) {
  state.presetError = message;
}

function hidePresetError() {
  state.presetError = "";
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
    const preset = validatePresetData(JSON.parse(state.presetDraft));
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
    state.presetDraft = JSON.stringify(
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
    applyPresetJson(state.presetDraft);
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
      state.estimatedLightLabel = `Est. Light: ${detected}°`;
      syncControlsFromState();
      invalidateAllFrames();
      scheduleRecompute(true);
      schedulePersistedStateSave();
    } else {
      state.estimatedLightLabel = "Est. Light: None detected";
      setComputeStatus("No clear light direction found", "pending");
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
  state.downloadMenuOpen = false;
}

els.downloadBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!state.downloadReady) return;
  state.downloadMenuOpen = !state.downloadMenuOpen;
});

document.querySelectorAll(".download-option-btn").forEach((btn) => {
  btn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const mode = btn.dataset.exportMode || "current";
    closeDownloadMenu();
    if (mode === "split") {
      await openSplitDialog();
      return;
    }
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
    if (state.presetDialogOpen) {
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
  state.dragOverlayVisible = true;
});

els.dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
});

els.dropZone.addEventListener("dragleave", () => {
  dragCounter = Math.max(0, dragCounter - 1);
  if (dragCounter === 0) {
    state.dragOverlayVisible = false;
  }
});

els.dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dragCounter = 0;
  state.dragOverlayVisible = false;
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

els.sliderRelightRadius.addEventListener("input", () => {
  const val = Number(els.sliderRelightRadius.value);
  state.relight.radius = val;
  els.valRelightRadius.textContent = `${val} px`;
  scheduleRelightRender();
});
enableSliderWheel(els.sliderRelightRadius);
enableValueDoubleClickEdit(els.sliderRelightRadius, els.valRelightRadius, " px", (clamped) => {
  state.relight.radius = clamped;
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

els.inputRelightColor.addEventListener("input", scheduleRelightRender);

els.inputBackgroundColor.addEventListener("change", applyBackgroundSettings);
els.toggleHideBackground.addEventListener("change", applyBackgroundSettings);
els.detectBackgroundBtn.addEventListener("click", detectBackground);
els.sampleBackgroundBtn.disabled = typeof window.EyeDropper !== "function";
els.sampleBackgroundBtn.addEventListener("click", async () => {
  try {
    const result = await new window.EyeDropper().open();
    state.background.color = result.sRGBHex.toLowerCase();
    applyBackgroundSettings();
    hideError();
  } catch (error) {
    if (error?.name !== "AbortError") {
      showError(`Could not sample screen color: ${error?.message || error}`);
    }
  }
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
document.querySelectorAll(".view-mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.viewMode = btn.dataset.view;
    requestViewportRender();
    schedulePersistedStateSave();
  });
});

els.roiToggleBtn.addEventListener("click", () => {
  state.roiMode = !state.roiMode;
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

els.gridToggleBtn.addEventListener("click", () => {
  state.showGrid = !state.showGrid;
  renderViewport();
  schedulePersistedStateSave();
});

return { closePresetModal, openPresetModal };
}
