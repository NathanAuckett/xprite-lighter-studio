<template>
<!-- Custom Preset Dialog -->
    <div
      id="preset-modal"
      v-show="state.presetDialogOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2"
      :aria-hidden="!state.presetDialogOpen"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="preset-dialog-title"
        class="w-full max-w-2xl max-h-[calc(100vh-1rem)] overflow-y-auto rounded-xl bg-[#161a24] border border-slate-700/90 shadow-2xl shadow-black/70 p-3 sm:p-4 space-y-3"
      >
        <header class="flex items-center justify-between gap-3">
          <h2 id="preset-dialog-title" class="text-sm font-semibold text-slate-100">
            Custom Preset (JSON)
          </h2>
          <button
            id="preset-close-btn"
            type="button"
            aria-label="Close preset dialog"
            class="px-2 py-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-700 transition"
          >
            &times;
          </button>
        </header>
        <div class="flex flex-wrap gap-2">
          <button
            id="preset-download-btn"
            type="button"
            class="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition"
          >
            Download JSON
          </button>
          <button
            id="preset-load-btn"
            type="button"
            class="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition"
          >
            Load File
          </button>
        </div>
        <label for="preset-json" class="sr-only">Custom preset JSON</label>
        <textarea
          id="preset-json"
          rows="24"
          v-model="state.presetDraft"
          spellcheck="false"
          aria-label="Custom preset JSON"
          class="w-full rounded-lg bg-slate-950 border border-slate-700/80 px-3 py-2 text-xs leading-relaxed font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
        ></textarea>
        <p v-if="state.presetError" id="preset-error" class="text-xs text-rose-300" role="alert">{{ state.presetError }}</p>
        <button
          id="preset-apply-btn"
          type="button"
          class="w-full px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition"
        >
          Apply JSON
        </button>
        <input id="preset-file-input" type="file" accept="application/json,.json" class="hidden" />
      </section>
    </div>
</template>

<script setup>
defineProps({
  state: { type: Object, required: true },
  actions: { type: Object, default: null },
});
</script>
