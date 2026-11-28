<script setup lang="ts">
import { ref } from 'vue';
import Icon from './Icon.vue';
import Popover from './Popover.vue';

export interface MenuItem {
  id: string;
  label?: string;
  icon?: string;
  hint?: string;
  disabled?: boolean;
  danger?: boolean;
  /** Shows a tick, for the current choice in a list. */
  check?: boolean;
  separator?: boolean;
  run?: () => void;
}
defineProps<{ items: MenuItem[]; placement?: 'bottom-start' | 'bottom-end' }>();

const open = ref(false);
const anchor = ref<HTMLElement | null>(null);
</script>

<template>
  <span ref="anchor" class="inline-flex"><slot name="trigger" :open="open" :toggle="() => (open = !open)" /></span>
  <Popover v-model:open="open" :anchor="anchor" :placement="placement ?? 'bottom-end'">
    <div class="min-w-[210px] p-1" role="menu">
      <template v-for="it in items" :key="it.id">
        <div v-if="it.separator" class="my-1 h-px bg-line" role="separator" />
        <button
          v-else
          type="button"
          role="menuitem"
          :disabled="it.disabled"
          class="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-hover disabled:pointer-events-none disabled:opacity-40"
          :class="it.danger ? 'text-danger' : 'text-ink'"
          @click="(open = false), it.run?.()"
        >
          <Icon v-if="it.icon" :name="it.icon" :size="15" class="text-ink-2" />
          <span class="flex-1 truncate">{{ it.label }}</span>
          <span v-if="it.hint" class="text-[11px] text-ink-3">{{ it.hint }}</span>
          <Icon v-if="it.check" name="check" :size="14" class="text-accent" />
        </button>
      </template>
    </div>
  </Popover>
</template>
