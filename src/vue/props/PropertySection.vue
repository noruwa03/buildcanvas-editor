<script setup lang="ts">
import { ref } from 'vue';
import Icon from '../ui/Icon.vue';

const props = withDefaults(defineProps<{ title: string; open?: boolean; icon?: string }>(), { open: true });
const isOpen = ref(props.open);
</script>

<template>
  <section class="border-b border-line">
    <header class="flex h-9 items-center gap-1.5 pl-3 pr-2">
      <button type="button" class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left" :aria-expanded="isOpen" @click="isOpen = !isOpen">
        <Icon name="chevron-right" :size="13" class="text-ink-3 transition-transform" :class="isOpen ? 'rotate-90' : ''" />
        <Icon v-if="icon" :name="icon" :size="14" class="text-ink-3" />
        <span class="truncate text-xs font-semibold text-ink">{{ title }}</span>
      </button>
      <slot name="actions" />
    </header>
    <div v-show="isOpen" class="flex flex-col gap-1.5 px-3 pb-3"><slot /></div>
  </section>
</template>
