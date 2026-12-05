<template>
<aside class="w-full lg:w-[360px] xl:w-[390px] border-t lg:border-t-0 lg:border-l border-slate-800/90 bg-[#12151d] flex flex-col shrink-0 lg:max-h-[calc(100vh-3.5rem)]">
        <div class="p-4 overflow-y-auto thin-scroll space-y-5 flex-1">
          <!-- Preset & Reset Header -->
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Normal Map Parameters
            </h2>
            <button
              id="reset-defaults-btn"
              type="button"
              class="text-xs font-medium text-indigo-400 hover:text-indigo-300 px-2 py-1 rounded-md hover:bg-indigo-500/10 transition"
            >
              Reset Defaults
            </button>
          </div>

          <!-- Preset Selector -->
          <div>
            <label for="preset-select" class="block text-xs font-medium text-slate-300 mb-1.5">
              Surface Preset
            </label>
            <select
              id="preset-select"
              v-model="state.options.preset"
              class="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs font-medium text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              <option value="object">object</option>
              <option value="character">character</option>
              <option value="architecture">architecture</option>
              <option value="terrain">terrain</option>
            </select>
          </div>

          <!-- Sliders Group -->
          <div class="space-y-4">
            <SliderField id="slider-shapeStrength" v-model="state.options.shapeStrength" value-id="val-shapeStrength" label="shapeStrength" description="Overall silhouette dome inflation from distance-to-edge" :min="0" :max="100" :step="1" tone="indigo" />
            <SliderField id="slider-normalStrength" v-model="state.options.normalStrength" value-id="val-normalStrength" label="normalStrength" description="Intensity of fine surface relief and normal contrast" :min="0" :max="100" :step="1" tone="indigo" />
            <SliderField id="slider-smoothing" v-model="state.options.smoothing" value-id="val-smoothing" label="smoothing" description="Blur passes applied to soften pixel stair-stepping" :min="0" :max="6" :step="1" tone="indigo" />
            <SliderField id="slider-facets" v-model="state.options.facets" value-id="val-facets" label="facets" description="Angular planar beveling vs. smooth rounded curvature" :min="0" :max="100" :step="1" tone="indigo" />
            <!-- paintedLightAngle + Auto-Estimate -->
            <div class="pt-2 border-t border-slate-800/80">
              <div class="flex items-start justify-between gap-2 mb-1.5">
                <div>
                  <label for="slider-paintedLightAngle" class="text-xs font-medium text-slate-300 block">paintedLightAngle (°)</label>
                  <span class="text-[11px] text-slate-500 block">Assumed direction of existing baked shading on sprite</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    id="auto-estimate-btn"
                    type="button"
                    class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-indigo-300 border border-slate-700 transition"
                  >
                    Auto-Estimate
                  </button>
                  <span id="val-paintedLightAngle" class="text-xs font-mono text-indigo-300 w-10 text-right">{{ state.options.paintedLightAngle }}°</span>
                </div>
              </div>
              <input id="slider-paintedLightAngle" type="range" min="-180" max="180" step="1" v-model.number="state.options.paintedLightAngle" class="studio-slider" />
            </div>
            <SliderField id="slider-paintedLightInfluence" v-model="state.options.paintedLightInfluence" value-id="val-paintedLightInfluence" label="paintedLightInfluence" description="How strongly baked shading shapes surface depth" :min="0" :max="100" :step="1" tone="indigo" />
          </div>

          <!-- Toggles Group -->
          <div class="pt-2 border-t border-slate-800/80 space-y-2.5">
            <label class="flex items-center justify-between gap-3 cursor-pointer py-1">
              <div>
                <span class="text-xs font-medium text-slate-300 block">mergeOutlines</span>
                <span class="text-[11px] text-slate-500 block">Treat dark outline pixels as part of the outer silhouette</span>
              </div>
              <input id="toggle-mergeOutlines" v-model="state.options.mergeOutlines" type="checkbox" class="w-4 h-4 rounded accent-indigo-500 cursor-pointer shrink-0" />
            </label>

            <label class="flex items-center justify-between gap-3 cursor-pointer py-1">
              <div>
                <span class="text-xs font-medium text-slate-300 block">invertY</span>
                <span class="text-[11px] text-slate-500 block">Flip green channel for DirectX (+Y down)</span>
              </div>
              <input id="toggle-invertY" v-model="state.options.invertY" type="checkbox" class="w-4 h-4 rounded accent-indigo-500 cursor-pointer shrink-0" />
            </label>
          </div>

          <!-- Optional Albedo Background Removal -->
          <div class="pt-3 border-t border-slate-800/80 space-y-3">
            <div>
              <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Background
              </h3>
              <p class="text-[11px] text-slate-500">Detect an edge color or choose one to hide from the albedo and normal map.</p>
            </div>
            <div class="flex items-center justify-between gap-3">
              <label for="input-backgroundColor" class="text-xs font-medium text-slate-300">Background Color</label>
              <input
                id="input-backgroundColor"
                v-model="state.background.color"
                type="color"
                aria-label="Background color"
                class="h-8 w-10 cursor-pointer rounded border border-slate-700 bg-slate-950 p-1"
              />
            </div>
            <div class="flex gap-2">
              <button
                id="detect-background-btn"
                type="button"
                class="flex-1 px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-indigo-300 border border-slate-700 transition"
              >
                Detect BG
              </button>
              <button
                id="sample-background-btn"
                type="button"
                title="Sample a color from the screen"
                class="flex-1 px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-indigo-300 border border-slate-700 transition disabled:opacity-40 disabled:pointer-events-none"
              >
                Sample Screen
              </button>
            </div>
            <label class="flex items-center justify-between gap-3 cursor-pointer py-1">
              <div>
                <span class="text-xs font-medium text-slate-300 block">Hide Background</span>
                <span class="text-[11px] text-slate-500 block">Remove exact color matches from the albedo and generated normal map</span>
              </div>
              <input
                id="toggle-hideBackground"
                v-model="state.background.hide"
                type="checkbox"
                class="w-4 h-4 rounded accent-indigo-500 cursor-pointer shrink-0"
              />
            </label>
          </div>

          <!-- Optional Live Relight Preview Section -->
          <div class="pt-3 border-t border-slate-800/80 space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Light Preview
                </h3>
                <p class="text-[11px] text-slate-500">Preview only — never alters normal map output</p>
              </div>
              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input id="toggle-relight" v-model="state.relight.enabled" type="checkbox" class="w-4 h-4 rounded accent-indigo-500 cursor-pointer" />
                <span class="text-xs font-medium text-slate-200">Enable</span>
              </label>
            </div>

            <div id="relight-controls" class="space-y-3.5 transition-opacity" :class="{ 'opacity-45 pointer-events-none': !state.relight.enabled }">
              <SliderField id="slider-relightAngle" v-model="state.relight.angle" value-id="val-relightAngle" label="Light Direction (°)" description="Azimuth angle of the preview point light (or right-drag canvas)" :min="-180" :max="180" :step="1" tone="amber" suffix="°" />
              <SliderField id="slider-relightHeight" v-model="state.relight.height" value-id="val-relightHeight" label="Light Height" description="Z-elevation of the light source above the sprite plane" :min="0" :max="600" :step="1" tone="amber" />
              <SliderField id="slider-relightRadius" v-model="state.relight.radius" value-id="val-relightRadius" label="Light Radius" description="Falloff scale in sprite pixels; smaller values confine the light more closely" :min="1" :max="256" :step="1" tone="amber" suffix=" px" />
              <SliderField id="slider-relightBrightness" v-model="state.relight.brightness" value-id="val-relightBrightness" label="Light Brightness" description="Intensity of the preview point light" :min="0" :max="500" :step="10" tone="amber" />
              <SliderField id="slider-relightAmbient" v-model="state.relight.ambient" value-id="val-relightAmbient" label="Ambient" description="Base fill illumination across unlit shadow areas" :min="0" :max="100" :step="1" tone="amber" />
              <div class="flex items-start justify-between gap-2">
                <div>
                  <label for="input-relightColor" class="block text-xs font-medium text-slate-300">Light Color</label>
                  <span class="block text-[11px] text-slate-500">RGB tint for the preview point light</span>
                </div>
                <input id="input-relightColor" v-model="state.relight.color" type="color" aria-label="Light color" class="h-8 w-10 cursor-pointer rounded border border-slate-700 bg-slate-950 p-1" />
              </div>
            </div>
          </div>
        </div>
      </aside>
</template>

<script setup>
import SliderField from "./SliderField.vue";

defineProps({
  state: { type: Object, required: true },
  actions: { type: Object, default: null },
});
</script>
