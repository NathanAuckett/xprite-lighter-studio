<template>
<!-- Canvas Viewport Container -->
        <div
          id="viewport-container"
          class="flex-1 min-h-[320px] lg:min-h-0 min-w-0 relative overflow-hidden select-none cursor-grab active:cursor-grabbing"
          @contextmenu="actions?.onContextMenu"
          @wheel="actions?.onWheel"
          @pointerdown="actions?.onPointerDown"
          @pointermove="actions?.onPointerMove"
          @pointerup="actions?.onPointerEnd"
          @pointercancel="actions?.onPointerEnd"
          @pointerleave="actions?.onPointerLeave"
        >
          <canvas id="main-canvas" class="pixel-canvas absolute inset-0"></canvas>

          <!-- Split Wipe Divider Handle (visible in 'split' mode) -->
          <div id="split-handle" v-show="state.splitHandleVisible" :style="{ left: state.splitHandleLeft }" class="absolute top-0 bottom-0 w-0.5 bg-indigo-400/90 pointer-events-none z-10 shadow-[0_0_8px_rgba(99,102,241,0.8)]">
            <div class="w-6 h-6 -ml-3 top-1/2 -translate-y-1/2 relative rounded-full bg-indigo-600 border-2 border-indigo-200 flex items-center justify-center text-[10px] font-mono text-white shadow-md">
              ⇄
            </div>
          </div>

          <!-- Floating Bottom Info Bar -->
          <div class="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div class="px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-slate-300 flex items-center gap-3">
              <span id="meta-dimensions">{{ state.metaDimensions }}</span>
              <span class="text-slate-600">|</span>
              <span id="meta-pixels">{{ state.metaPixels }}</span>
              <span class="text-slate-600">|</span>
              <span id="meta-est-light">{{ state.estimatedLightLabel }}</span>
            </div>

            <div class="flex items-center gap-2">
              <span
                id="compute-badge"
                class="px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800"
                :class="{
                  'text-emerald-300': state.computeStatusTone === 'ready' || state.computeStatusTone === 'success',
                  'text-amber-300': state.computeStatusTone === 'pending',
                  'text-rose-300': state.computeStatusTone === 'error',
                }"
              >
                {{ state.computeStatus }}
              </span>
              <span id="cursor-readout" class="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-[#12151d]/90 backdrop-blur border border-slate-800 text-slate-400">
                {{ state.cursorReadout }}
              </span>
            </div>
          </div>

          <!-- Drag-and-Drop Overlay -->
          <div
            id="drop-overlay"
            v-show="state.dragOverlayVisible"
            class="absolute inset-0 z-20 bg-indigo-950/75 backdrop-blur-xs border-2 border-dashed border-indigo-400 flex flex-col items-center justify-center gap-2 pointer-events-none"
          >
            <div class="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <p class="text-sm font-semibold text-white">Drop sprite image(s) to generate normal maps</p>
            <p class="text-xs text-indigo-200/80">Drop multiple files at once to load as animation frames</p>
          </div>
        </div>
</template>

<script setup>
defineProps({
  state: { type: Object, required: true },
  actions: { type: Object, default: null },
});
</script>
