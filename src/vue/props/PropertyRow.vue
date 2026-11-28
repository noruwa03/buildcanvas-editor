<script setup lang="ts">
import { vTip } from '../ui/tooltip';
defineProps<{ label?: string; hint?: string; wide?: boolean }>();
</script>

<template>
  <div class="flex flex-col gap-0.5">
    <div class="grid min-h-7 items-center gap-2" :class="wide ? 'grid-cols-1' : 'grid-cols-[84px_minmax(0,1fr)]'">
      <label v-if="label" class="line-clamp-2 break-words text-xs leading-[1.15] text-ink-2" v-tip="label">{{ label }}</label>
      <div class="flex min-w-0 items-center gap-1.5"><slot /></div>
    </div>
    <p v-if="hint" class="pl-[92px] text-[11px] leading-snug text-ink-3" :class="wide ? '!pl-0' : ''">{{ hint }}</p>
  </div>
</template>
