<template>
<!-- Top Header Bar -->
    <header class="h-14 border-b border-slate-800/90 bg-[#12151c] px-4 flex items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center shrink-0">
          <svg class="w-4 h-4 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3v18M3 12h18" stroke-opacity="0.4" />
            <circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.35" />
          </svg>
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <h1 class="text-sm sm:text-base font-semibold tracking-tight text-slate-100 truncate">
              Pixel Normal Map Studio
            </h1>
            <span
              id="module-badge"
              class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono border"
              :class="{
                'bg-amber-500/15 text-amber-300 border-amber-500/30': state.moduleStatus === 'loading',
                'bg-emerald-500/15 text-emerald-300 border-emerald-500/30': state.moduleStatus === 'ready',
                'bg-rose-500/15 text-rose-300 border-rose-500/30': state.moduleStatus === 'error',
              }"
            >
              {{ state.moduleStatus === "ready" ? "@xprite/lighter ready" : state.moduleStatus === "error" ? "Module load failed" : "Loading @xprite/lighter…" }}
            </span>
          </div>
        </div>
      </div>

      <!-- Top Action Controls -->
      <div class="flex items-center gap-2 shrink-0">
        <label
          for="file-input"
          class="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition"
          title="Load one or multiple sprite frames"
        >
          <svg class="w-3.5 h-3.5 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span>Load Image(s)</span>
        </label>
        <input id="file-input" type="file" accept="image/png,image/webp,image/*" multiple class="hidden" />

        <BaseButton
          id="sample-btn"
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/70 hover:bg-slate-800 text-slate-200 border border-slate-700/80 transition"
          title="Load built-in procedural shaded sprite"
        >
          <span>Sample Sprite</span>
        </BaseButton>

        <BaseButton
          id="sample-anim-btn"
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/70 hover:bg-slate-800 text-slate-200 border border-slate-700/80 transition"
          title="Load built-in 6-frame animated crystal sprite"
        >
          <span>Sample Anim</span>
        </BaseButton>

        <BaseButton
          id="preset-open-btn"
          type="button"
          aria-haspopup="dialog"
          aria-controls="preset-modal"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition"
          title="Edit, load, or download a custom preset"
        >
          <span>Presets</span>
        </BaseButton>

        <!-- Download Dropdown -->
        <div id="download-dropdown" class="relative">
          <button
            id="download-btn"
            type="button"
            :disabled="!state.downloadReady"
            aria-haspopup="true"
            :aria-expanded="state.downloadMenuOpen ? 'true' : 'false'"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none text-white shadow-sm shadow-indigo-950/60 transition"
          >
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Download Normal PNG</span>
            <svg class="w-3 h-3 opacity-80" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" />
            </svg>
          </button>

          <div
            id="download-menu"
            role="menu"
            v-show="state.downloadMenuOpen"
            class="absolute right-0 mt-1.5 w-64 rounded-xl bg-[#161a24] border border-slate-700/90 shadow-xl shadow-black/60 py-1.5 z-30"
          >
            <button
              type="button"
              role="menuitem"
              data-export-mode="current"
              class="download-option-btn w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-indigo-600/25 hover:text-white flex items-center justify-between gap-2 transition"
            >
              <span class="font-medium">current image</span>
              <span class="text-[10px] font-mono text-slate-400">_normal.png</span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-export-mode="all-indexed"
              class="download-option-btn w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-indigo-600/25 hover:text-white flex items-center justify-between gap-2 transition"
            >
              <span class="font-medium">all images - original names + '_n' + index</span>
              <span class="text-[10px] font-mono text-slate-400 shrink-0">_n0.png / .zip</span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-export-mode="all-original"
              class="download-option-btn w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-indigo-600/25 hover:text-white flex items-center justify-between gap-2 transition"
            >
              <span class="font-medium">all images - original names</span>
              <span class="text-[10px] font-mono text-slate-400 shrink-0">.png / .zip</span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-export-mode="split"
              class="download-option-btn w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-indigo-600/25 hover:text-white flex items-center justify-between gap-2 transition"
            >
              <span class="font-medium">split current image into tiles</span>
              <span class="text-[10px] font-mono text-slate-400 shrink-0">.zip</span>
            </button>
          </div>
        </div>
      </div>
    </header>
</template>

<script setup>
import BaseButton from "./BaseButton.vue";

defineProps({
  state: { type: Object, required: true },
  actions: { type: Object, default: null },
});
</script>
