<template>
  <div id="app" class="min-h-screen flex flex-col">
    <AppHeader :state="state" :actions="studio?.actions" />
    <!-- Non-blocking Status / Error Toast Banner -->
    <div v-if="state.statusVisible" id="status-banner" class="border-b border-rose-500/40 bg-rose-950/70 text-rose-200 px-4 py-2 text-xs flex items-center justify-between gap-3">
      <span id="status-message" class="font-mono">{{ state.statusMessage }}</span>
      <button id="dismiss-banner-btn" type="button" class="text-rose-300 hover:text-white px-2 py-0.5 rounded bg-rose-900/60" @click="studio?.actions.hideError()">
        Dismiss
      </button>
    </div>
    <main class="flex-1 flex flex-col lg:flex-row min-h-0">
      <ViewportWorkspace :state="state" :actions="studio?.actions" />
      <ParameterPanel :state="state" :actions="studio?.actions" />
    </main>
    <PresetDialog :state="state" :actions="studio?.actions" />
    <SplitExportDialog :state="state" :actions="studio?.actions" />
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, shallowRef } from "vue";
import AppHeader from "./components/AppHeader.vue";
import ViewportWorkspace from "./components/ViewportWorkspace.vue";
import ParameterPanel from "./components/ParameterPanel.vue";
import PresetDialog from "./components/PresetDialog.vue";
import SplitExportDialog from "./components/SplitExportDialog.vue";
import { mountStudio } from "./services/studioController.js";
import { createStudioState } from "./stores/studioState.js";

const state = createStudioState();
const studio = shallowRef(null);
onMounted(() => {
  studio.value = mountStudio(state);
});
onBeforeUnmount(() => studio.value?.dispose());
</script>
