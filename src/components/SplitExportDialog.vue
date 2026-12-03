<template>
  <div
    v-if="state.splitDialogOpen"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
    @click.self="actions?.closeSplitDialog()"
  >
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="split-dialog-title"
      class="w-full max-w-5xl max-h-[calc(100vh-1.5rem)] overflow-y-auto rounded-xl bg-[#161a24] border border-slate-700/90 shadow-2xl shadow-black/70 p-4 sm:p-5 space-y-4"
    >
      <header class="flex items-center justify-between gap-3">
        <div>
          <h2 id="split-dialog-title" class="text-sm font-semibold text-slate-100">
            Split Normal Map
          </h2>
          <p class="mt-1 text-xs text-slate-400">
            The ZIP includes the full image and row-major tiles named 00001.png, 00002.png, etc.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close split dialog"
          class="px-2 py-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-700 transition"
          @click="actions?.closeSplitDialog()"
        >
          &times;
        </button>
      </header>

      <div class="h-[55vh] min-h-48 rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 flex items-center justify-center overflow-hidden">
        <p v-if="state.splitPreviewLoading" class="text-sm text-slate-400" role="status">
          Generating full-resolution normal map preview…
        </p>
        <p v-else-if="!normal" class="text-sm text-slate-400" role="status">
          Normal map preview is not available.
        </p>
        <div
          v-else
          class="relative max-w-full checkerboard"
          :style="previewStyle"
        >
          <canvas
            ref="previewCanvas"
            :width="normal.width"
            :height="normal.height"
            class="block w-full h-full pixelated"
            aria-label="Normal map split preview"
          ></canvas>
          <svg
            class="absolute inset-0 w-full h-full pointer-events-none"
            :viewBox="`0 0 ${normal.width} ${normal.height}`"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <line
              v-for="(position, index) in verticalLines"
              :key="`column-${index}`"
              :x1="position"
              y1="0"
              :x2="position"
              :y2="normal.height"
              stroke="#facc15"
              stroke-width="2"
              stroke-dasharray="5 3"
              vector-effect="non-scaling-stroke"
            />
            <line
              v-for="(position, index) in horizontalLines"
              :key="`row-${index}`"
              x1="0"
              :y1="position"
              :x2="normal.width"
              :y2="position"
              stroke="#facc15"
              stroke-width="2"
              stroke-dasharray="5 3"
              vector-effect="non-scaling-stroke"
            />
          </svg>
        </div>
      </div>

      <div class="flex flex-wrap items-end justify-end gap-3">
        <label class="flex flex-col gap-1 text-xs text-slate-300">
          Rows
          <input
            v-model.number="state.splitRows"
            type="number"
            min="1"
            :max="normal?.height || 1"
            step="1"
            class="w-24 rounded-md bg-slate-950 border border-slate-700 px-2.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
          />
        </label>
        <label class="flex flex-col gap-1 text-xs text-slate-300">
          Columns
          <input
            v-model.number="state.splitColumns"
            type="number"
            min="1"
            :max="normal?.width || 1"
            step="1"
            class="w-24 rounded-md bg-slate-950 border border-slate-700 px-2.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
          />
        </label>
        <button
          type="button"
          :disabled="!validSplit || state.splitPreviewLoading || state.splitExporting"
          class="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none text-white transition"
          @click="saveSplit"
        >
          {{ state.splitExporting ? "Preparing ZIP…" : "Save PNG + split tiles" }}
        </button>
      </div>
      <p v-if="normal" class="text-right text-[11px] text-slate-500">
        {{ Number(state.splitRows) * Number(state.splitColumns) }} tiles ·
        {{ normal.width }} × {{ normal.height }} px
      </p>
      <p v-if="!validSplit" class="text-right text-[11px] text-rose-300" role="alert">
        Choose whole-number rows and columns that fit the image (up to 65,534 tiles).
      </p>
    </section>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw, watch } from "vue";

const props = defineProps({
  state: { type: Object, required: true },
  actions: { type: Object, default: null },
});

const previewCanvas = ref(null);
const normal = computed(() => props.state.normal);
const previewStyle = computed(() => {
  if (!normal.value) return {};
  return {
    aspectRatio: `${normal.value.width} / ${normal.value.height}`,
    width: `min(100%, calc(52vh * ${normal.value.width} / ${normal.value.height}))`,
  };
});
const validSplit = computed(() => {
  const rows = Number(props.state.splitRows);
  const columns = Number(props.state.splitColumns);
  return (
    Number.isInteger(rows) &&
    rows >= 1 &&
    rows <= (normal.value?.height || 0) &&
    Number.isInteger(columns) &&
    columns >= 1 &&
    columns <= (normal.value?.width || 0) &&
    rows * columns <= 65534
  );
});
const verticalLines = computed(() => {
  const count = Number(props.state.splitColumns);
  if (!normal.value || !Number.isInteger(count) || count < 2) return [];
  return Array.from({ length: count - 1 }, (_, index) =>
    Math.floor(((index + 1) * normal.value.width) / count),
  );
});
const horizontalLines = computed(() => {
  const count = Number(props.state.splitRows);
  if (!normal.value || !Number.isInteger(count) || count < 2) return [];
  return Array.from({ length: count - 1 }, (_, index) =>
    Math.floor(((index + 1) * normal.value.height) / count),
  );
});

async function drawPreview() {
  if (!props.state.splitDialogOpen || !props.state.normalIsFull) return;
  await nextTick();
  const canvas = previewCanvas.value;
  const source = props.state.normalCanvas && toRaw(props.state.normalCanvas);
  if (!canvas || !source) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.drawImage(source, 0, 0);
}

watch(
  () => [
    props.state.splitDialogOpen,
    props.state.splitPreviewLoading,
    props.state.normalRevision,
  ],
  drawPreview,
  { flush: "post", immediate: true },
);

function handleEscape(event) {
  if (event.key === "Escape" && props.state.splitDialogOpen) {
    props.actions?.closeSplitDialog();
  }
}

onMounted(() => window.addEventListener("keydown", handleEscape));
onBeforeUnmount(() => window.removeEventListener("keydown", handleEscape));

async function saveSplit() {
  if (!validSplit.value) return;
  await props.actions?.exportNormalMaps("split", {
    rows: Number(props.state.splitRows),
    columns: Number(props.state.splitColumns),
  });
}
</script>
