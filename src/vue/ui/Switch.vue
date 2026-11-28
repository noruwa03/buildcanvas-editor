<script setup lang="ts">
defineProps<{ modelValue: boolean; label?: string; disabled?: boolean }>();
defineEmits<{ 'update:modelValue': [value: boolean] }>();
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="label"
    :disabled="disabled"
    class="relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-40"
    :class="modelValue ? 'bg-accent' : 'bg-line-strong'"
    @click="$emit('update:modelValue', !modelValue)"
  >
    <span class="absolute left-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-transform" :class="modelValue ? 'translate-x-3' : 'translate-x-0'" />
  </button>
</template>
