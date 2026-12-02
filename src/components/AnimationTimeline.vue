<template>
<!-- Animation Timeline & Frame Thumbnail Strip -->
        <div
          id="timeline-bar"
          class="border-t border-slate-800/90 bg-[#11141c] px-3 py-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 z-10"
        >
          <!-- Playback Controls & FPS -->
          <div class="flex items-center gap-2 shrink-0">
            <button
              id="play-pause-btn"
              type="button"
              class="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none text-white transition min-w-[82px]"
              title="Generate all frame normal maps and play/pause animation (Space)"
            >
              <svg id="icon-play" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
              <svg id="icon-pause" class="w-3.5 h-3.5 hidden" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
              <span id="play-pause-label">Play</span>
            </button>

            <div class="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800">
              <label for="fps-input" class="text-[11px] font-medium text-slate-400">FPS</label>
              <input
                id="fps-input"
                type="number"
                min="1"
                max="60"
                step="1"
                value="12"
                class="w-12 bg-slate-950 border border-slate-700/80 rounded px-1.5 py-0.5 text-xs font-mono text-indigo-300 text-right focus:outline-none focus:border-indigo-500"
              />
            </div>

            <span id="frame-counter" class="text-[11px] font-mono text-slate-400 px-1.5 whitespace-nowrap">
              Frame 1 / 1
            </span>
          </div>

          <!-- Horizontal Scrollable Frame Thumbnails -->
          <div
            id="frame-strip"
            class="flex-1 flex items-center gap-2 overflow-x-auto thin-scroll py-0.5 min-h-[54px]"
            role="listbox"
            aria-label="Animation frames"
          ></div>
        </div>
</template>
