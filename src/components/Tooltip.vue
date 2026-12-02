<template>
  <span class="group relative inline-flex align-middle" tabindex="0" :aria-label="content">
    <span aria-hidden="true" class="ml-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-600 text-[9px] text-slate-400">?</span>
    <span role="tooltip" class="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 w-52 -translate-x-1/2 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] leading-relaxed text-slate-200 opacity-0 shadow-xl transition group-hover:opacity-100 group-focus:opacity-100">{{ content }}</span>
  </span>
</template>

<script setup>
defineProps({
  content: { type: String, required: true },
});
</script>
