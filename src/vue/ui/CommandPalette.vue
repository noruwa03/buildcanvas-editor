<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import Icon from './Icon.vue';
import Kbd from './Kbd.vue';

export interface Command { id: string; title: string; group: string; icon?: string; hint?: string; keywords?: string; run: () => void }
const props = defineProps<{ commands: Command[] }>();
const emit = defineEmits<{ close: [] }>();

const query = ref('');
const index = ref(0);
const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);

const results = computed(() => {
  const q = query.value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const hit = (c: Command) => {
    const hay = `${c.title} ${c.group} ${c.keywords ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  return props.commands.filter(hit).slice(0, 60);
});
watch(results, () => (index.value = 0));
onMounted(() => nextTick(() => input.value?.focus()));

function run(c: Command | undefined) {
  if (!c) return;
  emit('close');
  c.run();
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') index.value = Math.min(results.value.length - 1, index.value + 1);
  else if (e.key === 'ArrowUp') index.value = Math.max(0, index.value - 1);
  else if (e.key === 'Enter') run(results.value[index.value]);
  else if (e.key === 'Escape') emit('close');
  else return;
  e.preventDefault();
  e.stopPropagation();
  nextTick(() => list.value?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }));
}
</script>

<template>
  <div class="animate-fade absolute inset-0 z-[60] flex items-start justify-center bg-black/30 pt-[11%]" @pointerdown.self="emit('close')">
    <div class="animate-pop flex max-h-[70%] w-[560px] max-w-[92%] flex-col overflow-hidden rounded-xl border border-line bg-raised shadow-pop" role="dialog" aria-label="Command palette" @keydown="onKey">
      <div class="flex items-center gap-2.5 border-b border-line px-3.5">
        <Icon name="search" :size="16" class="text-ink-3" />
        <input ref="input" v-model="query" type="text" placeholder="Type a command or search components" class="h-12 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-3" aria-label="Command" />
        <Kbd>Esc</Kbd>
      </div>
      <div ref="list" class="bc-scroll min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox">
        <p v-if="!results.length" class="px-3 py-8 text-center text-xs text-ink-3">Nothing matches "{{ query }}".</p>
        <template v-for="(c, i) in results" :key="c.id">
          <div v-if="i === 0 || results[i - 1]!.group !== c.group" class="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-ink-3">{{ c.group }}</div>
          <button
            type="button"
            role="option"
            :aria-selected="i === index"
            :data-active="i === index"
            class="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-ink"
            :class="i === index ? 'bg-hover' : ''"
            @pointermove="index = i"
            @click="run(c)"
          >
            <span class="grid h-6 w-6 place-items-center rounded-md bg-sunken text-ink-2"><Icon :name="c.icon ?? 'box'" :size="14" /></span>
            <span class="flex-1 truncate">{{ c.title }}</span>
            <span v-if="c.hint" class="text-[11px] text-ink-3">{{ c.hint }}</span>
          </button>
        </template>
      </div>
    </div>
  </div>
</template>
