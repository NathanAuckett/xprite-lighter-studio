<template>
  <section
        id="drop-zone"
        class="flex-1 flex flex-col min-w-0 min-h-[420px] lg:min-h-0 relative bg-[#0b0d12]"
      >
    <ViewportToolbar />
    <SpriteViewport />
    <AnimationTimeline />
  </section>
</template>

<script setup>
import ViewportToolbar from "./ViewportToolbar.vue";
import SpriteViewport from "./SpriteViewport.vue";
import AnimationTimeline from "./AnimationTimeline.vue";
</script>
