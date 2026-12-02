<template>
<!-- Viewport Toolbar -->
        <div class="border-b border-slate-800/80 bg-[#11141c]/95 px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-10">
          <!-- View Mode Switcher -->
          <div class="inline-flex rounded-lg bg-slate-900 p-0.5 border border-slate-800" role="group" aria-label="Viewport mode">
            <button data-view="side-by-side" type="button" class="view-mode-btn px-2.5 py-1 rounded-md text-xs font-medium transition" :class="state.viewMode === 'side-by-side' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'">
              Side-by-Side
            </button>
            <button data-view="split" type="button" class="view-mode-btn px-2.5 py-1 rounded-md text-xs font-medium transition" :class="state.viewMode === 'split' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'">
              Split Wipe
            </button>
            <button data-view="overlay" type="button" class="view-mode-btn px-2.5 py-1 rounded-md text-xs font-medium transition" :class="state.viewMode === 'overlay' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'">
              Overlay
            </button>
            <button data-view="normal" type="button" class="view-mode-btn px-2.5 py-1 rounded-md text-xs font-medium transition" :class="state.viewMode === 'normal' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'">
              Normal Only
            </button>
            <button data-view="source" type="button" class="view-mode-btn px-2.5 py-1 rounded-md text-xs font-medium transition" :class="state.viewMode === 'source' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'">
              Source Only
            </button>
          </div>

          <!-- Overlay Opacity Control (visible when 'overlay' mode is active) -->
          <div id="overlay-controls" v-show="state.viewMode === 'overlay'" class="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-indigo-500/35">
            <label for="slider-overlayOpacity" class="text-[11px] font-medium text-slate-300 whitespace-nowrap">
              Normal Opacity
            </label>
            <input
              id="slider-overlayOpacity"
              type="range"
              min="0"
              max="100"
              step="1"
              :value="Math.round(state.overlayOpacity * 100)"
              class="studio-slider !w-24 sm:!w-32"
            />
            <span id="val-overlayOpacity" class="text-[11px] font-mono text-indigo-300 w-9 text-right">{{ Math.round(state.overlayOpacity * 100) }}%</span>
          </div>

          <!-- Zoom Presets & Grid Toggle -->
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              id="roi-toggle-btn"
              type="button"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition"
              :class="state.roiMode ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/50' : 'bg-slate-900 hover:bg-slate-800 text-slate-400 border-slate-800'"
              title="Generate only the visible viewport region + 48px margin for fast previews on huge images"
            >
              <span>Viewport ROI</span>
            </button>

            <button
              id="full-gen-btn"
              type="button"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 transition"
              title="Force full-image normal map generation now"
            >
              <span>Full Pass</span>
            </button>

            <button id="zoom-fit-btn" type="button" class="px-2 py-1 rounded-md text-xs font-mono bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 transition">
              Fit
            </button>
            <button data-zoom="1" type="button" class="zoom-preset-btn px-2 py-1 rounded-md text-xs font-mono bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition">1x</button>
            <button data-zoom="4" type="button" class="zoom-preset-btn px-2 py-1 rounded-md text-xs font-mono bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition">4x</button>
            <button data-zoom="16" type="button" class="zoom-preset-btn px-2 py-1 rounded-md text-xs font-mono bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition">16x</button>
            <button data-zoom="32" type="button" class="zoom-preset-btn px-2 py-1 rounded-md text-xs font-mono bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition">32x</button>
            <button data-zoom="64" type="button" class="zoom-preset-btn px-2 py-1 rounded-md text-xs font-mono bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition">64x</button>

            <span id="zoom-readout" class="ml-1 px-2 py-1 rounded-md text-xs font-mono font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              {{ state.zoom.toFixed(2) }}x
            </span>

            <button
              id="grid-toggle-btn"
              type="button"
              class="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition"
              :class="{ 'border-indigo-500/60 text-indigo-300': state.showGrid }"
              title="Toggle pixel grid overlay (shown at ≥ 8x zoom)"
            >
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
              </svg>
              <span>Grid</span>
            </button>
          </div>
        </div>
</template>

<script setup>
defineProps({
  state: { type: Object, required: true },
  actions: { type: Object, default: null },
});
</script>
