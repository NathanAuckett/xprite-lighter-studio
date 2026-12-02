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
            <SliderField id="slider-shapeStrength" value-id="val-shapeStrength" label="shapeStrength" description="Overall silhouette dome inflation from distance-to-edge" :min="0" :max="100" :step="1" :initial-value="50" tone="indigo" />
            <SliderField id="slider-normalStrength" value-id="val-normalStrength" label="normalStrength" description="Intensity of fine surface relief and normal contrast" :min="0" :max="100" :step="1" :initial-value="50" tone="indigo" />
            <SliderField id="slider-smoothing" value-id="val-smoothing" label="smoothing" description="Blur passes applied to soften pixel stair-stepping" :min="0" :max="6" :step="1" :initial-value="1" tone="indigo" />
            <SliderField id="slider-facets" value-id="val-facets" label="facets" description="Angular planar beveling vs. smooth rounded curvature" :min="0" :max="100" :step="1" :initial-value="25" tone="indigo" />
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
                  <span id="val-paintedLightAngle" class="text-xs font-mono text-indigo-300 w-10 text-right">135°</span>
                </div>
              </div>
              <input id="slider-paintedLightAngle" type="range" min="-180" max="180" step="1" value="135" class="studio-slider" />
            </div>
            <SliderField id="slider-paintedLightInfluence" value-id="val-paintedLightInfluence" label="paintedLightInfluence" description="How strongly baked shading shapes surface depth" :min="0" :max="100" :step="1" :initial-value="60" tone="indigo" />
          </div>

          <!-- Toggles Group -->
          <div class="pt-2 border-t border-slate-800/80 space-y-2.5">
            <label class="flex items-center justify-between gap-3 cursor-pointer py-1">
              <div>
                <span class="text-xs font-medium text-slate-300 block">mergeOutlines</span>
                <span class="text-[11px] text-slate-500 block">Treat dark outline pixels as part of the outer silhouette</span>
              </div>
              <input id="toggle-mergeOutlines" type="checkbox" checked class="w-4 h-4 rounded accent-indigo-500 cursor-pointer shrink-0" />
            </label>

            <label class="flex items-center justify-between gap-3 cursor-pointer py-1">
              <div>
                <span class="text-xs font-medium text-slate-300 block">invertY</span>
                <span class="text-[11px] text-slate-500 block">Flip green channel for DirectX (+Y down)</span>
              </div>
              <input id="toggle-invertY" type="checkbox" class="w-4 h-4 rounded accent-indigo-500 cursor-pointer shrink-0" />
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
                <input id="toggle-relight" type="checkbox" class="w-4 h-4 rounded accent-indigo-500 cursor-pointer" />
                <span class="text-xs font-medium text-slate-200">Enable</span>
              </label>
            </div>

            <div id="relight-controls" class="opacity-45 pointer-events-none space-y-3.5 transition-opacity">
              <SliderField id="slider-relightAngle" value-id="val-relightAngle" label="Light Direction (°)" description="Azimuth angle of the preview point light (or right-drag canvas)" :min="-180" :max="180" :step="1" :initial-value="135" tone="amber" suffix="°" />
              <SliderField id="slider-relightHeight" value-id="val-relightHeight" label="Light Height" description="Z-elevation of the light source above the sprite plane" :min="1" :max="200" :step="1" :initial-value="40" tone="amber" />
              <SliderField id="slider-relightBrightness" value-id="val-relightBrightness" label="Light Brightness" description="Intensity and falloff reach of the preview light" :min="50" :max="1000" :step="10" :initial-value="400" tone="amber" />
              <SliderField id="slider-relightAmbient" value-id="val-relightAmbient" label="Ambient" description="Base fill illumination across unlit shadow areas" :min="0" :max="255" :step="1" :initial-value="30" tone="amber" />
            </div>
          </div>
        </div>
      </aside>
</template>

<script setup>
import SliderField from "./SliderField.vue";
</script>
