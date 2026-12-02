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
              :disabled="state.playPauseDisabled"
              class="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40 disabled:pointer-events-none text-white transition min-w-[82px]"
              :class="state.isPlaying ? 'bg-amber-600 hover:bg-amber-500' : 'bg-indigo-600 hover:bg-indigo-500'"
              title="Generate all frame normal maps and play/pause animation (Space)"
            >
              <svg v-if="!state.isPlaying" id="icon-play" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
              <svg v-else id="icon-pause" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
              <span id="play-pause-label">{{ state.isPlaying ? "Pause" : "Play" }}</span>
            </button>

            <div class="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800">
              <label for="fps-input" class="text-[11px] font-medium text-slate-400">FPS</label>
              <input
                id="fps-input"
                type="number"
                min="1"
                max="60"
                step="1"
                v-model.number="state.fps"
                class="w-12 bg-slate-950 border border-slate-700/80 rounded px-1.5 py-0.5 text-xs font-mono text-indigo-300 text-right focus:outline-none focus:border-indigo-500"
              />
            </div>

            <span id="frame-counter" class="text-[11px] font-mono text-slate-400 px-1.5 whitespace-nowrap">{{ state.frameCounterLabel }}</span>
          </div>

          <!-- Horizontal Scrollable Frame Thumbnails -->
          <div
            id="frame-strip"
            class="flex-1 flex items-center gap-2 overflow-x-auto thin-scroll py-0.5 min-h-[54px]"
            role="listbox"
            aria-label="Animation frames"
    >
      <button
        v-for="(frame, index) in state.frames"
        :key="frame.id"
        type="button"
        role="option"
        :aria-selected="index === state.activeFrameIndex ? 'true' : 'false'"
        :data-frame-index="index"
        :title="`#${index + 1} — ${frame.baseName} (${frame.sprite.width}×${frame.sprite.height})`"
        :class="index === state.activeFrameIndex
          ? 'group relative shrink-0 w-12 h-12 rounded-lg checkerboard border-2 border-indigo-400 shadow-[0_0_0_2px_rgba(99,102,241,0.28)] overflow-hidden transition'
          : 'group relative shrink-0 w-12 h-12 rounded-lg checkerboard border border-slate-700/90 hover:border-slate-500 opacity-80 hover:opacity-100 overflow-hidden transition'"
        @click="actions?.selectFrame(index, { scrollIntoView: false })"
      >
        <img :src="frame.thumbUrl" :alt="frame.baseName" class="w-full h-full object-contain pixelated pointer-events-none" />
        <span
          :class="index === state.activeFrameIndex
            ? 'absolute top-0.5 left-0.5 px-1 rounded bg-indigo-600/95 text-[9px] font-mono font-semibold text-white leading-tight pointer-events-none'
            : 'absolute top-0.5 left-0.5 px-1 rounded bg-slate-950/85 text-[9px] font-mono text-slate-300 leading-tight pointer-events-none'"
        >{{ index + 1 }}</span>
        <span
          :class="frame.normalIsFull
            ? 'absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.9)] pointer-events-none'
            : 'absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-slate-500/70 pointer-events-none'"
        ></span>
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
