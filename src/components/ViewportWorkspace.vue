<template>
  <section
        id="drop-zone"
        class="flex-1 flex flex-col min-w-0 min-h-[420px] lg:min-h-0 relative bg-[#0b0d12]"
      >
    <ViewportToolbar :state="state" :actions="actions" />
    <SpriteViewport :state="state" :actions="actions" />
    <AnimationTimeline :state="state" :actions="actions" />
  </section>
</template>

<script setup>
import ViewportToolbar from "./ViewportToolbar.vue";
import SpriteViewport from "./SpriteViewport.vue";
import AnimationTimeline from "./AnimationTimeline.vue";

defineProps({
  state: { type: Object, required: true },
  actions: { type: Object, default: null },
});
</script>
