<template>
  <div id="app" class="min-h-screen flex flex-col">
    <AppHeader />
    <!-- Non-blocking Status / Error Toast Banner -->
    <div id="status-banner" class="hidden border-b border-rose-500/40 bg-rose-950/70 text-rose-200 px-4 py-2 text-xs flex items-center justify-between gap-3">
      <span id="status-message" class="font-mono"></span>
      <button id="dismiss-banner-btn" type="button" class="text-rose-300 hover:text-white px-2 py-0.5 rounded bg-rose-900/60">
        Dismiss
      </button>
    </div>
    <main class="flex-1 flex flex-col lg:flex-row min-h-0">
      <ViewportWorkspace />
      <ParameterPanel />
    </main>
    <PresetDialog />
  </div>
</template>

<script setup>
import { onMounted } from "vue";
import AppHeader from "./components/AppHeader.vue";
import ViewportWorkspace from "./components/ViewportWorkspace.vue";
import ParameterPanel from "./components/ParameterPanel.vue";
import PresetDialog from "./components/PresetDialog.vue";
import { mountStudio } from "./services/studioController.js";

onMounted(() => {
  mountStudio();
});
</script>
