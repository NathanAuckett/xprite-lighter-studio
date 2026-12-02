<template>
  <div class="space-y-1">
    <div class="mb-1.5 flex items-start justify-between gap-2">
      <div>
        <div class="flex items-center">
          <label :for="id" class="block text-xs font-medium text-slate-300">{{ label }}</label>
          <Tooltip :content="description" />
        </div>
        <span class="block text-[11px] text-slate-500">{{ description }}</span>
      </div>
      <span :id="valueId" class="shrink-0 text-xs font-mono" :class="tone === 'amber' ? 'text-amber-300' : 'text-indigo-300'">{{ modelValue }}{{ suffix }}</span>
    </div>
    <input
      :id="id"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      :value="modelValue"
      class="studio-slider"
      @input="$emit('update:modelValue', Number($event.target.value))"
    />
  </div>
</template>

<script setup>
import Tooltip from "./Tooltip.vue";

defineProps({
  id: { type: String, required: true },
  valueId: { type: String, required: true },
  label: { type: String, required: true },
  description: { type: String, required: true },
  min: { type: Number, required: true },
  max: { type: Number, required: true },
  step: { type: Number, required: true },
  modelValue: { type: Number, required: true },
  suffix: { type: String, default: "" },
  tone: { type: String, default: "indigo" },
});

defineEmits(["update:modelValue"]);
</script>
