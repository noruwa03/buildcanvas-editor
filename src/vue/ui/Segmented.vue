<script setup lang="ts">
import Icon from './Icon.vue';
import { vTip } from './tooltip';

export interface SegOption { value: string; label?: string; icon?: string; title?: string }
defineProps<{ modelValue: string; options: SegOption[]; label?: string; full?: boolean }>();
defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
  <div role="group" :aria-label="label" class="inline-flex gap-0.5 rounded-ui bg-sunken p-0.5" :class="full ? 'flex w-full' : ''">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      v-tip="o.title ?? o.label"
      :aria-label="o.title ?? o.label"
      :aria-pressed="modelValue === o.value"
      class="inline-flex h-6 cursor-pointer items-center justify-center gap-1 rounded-[5px] px-2 text-xs font-medium transition-colors"
      :class="[full ? 'flex-1' : '', modelValue === o.value ? 'bg-raised text-ink shadow-sm' : 'text-ink-2 hover:text-ink']"
      @click="$emit('update:modelValue', o.value)"
    >
      <Icon v-if="o.icon" :name="o.icon" :size="14" />
      <span v-if="o.label">{{ o.label }}</span>
    </button>
  </div>
</template>
