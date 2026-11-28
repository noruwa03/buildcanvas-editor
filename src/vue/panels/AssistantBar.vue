<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import { useBc } from '../context';
import { applyOps, catalog } from '../../core/ops';
import { vTip } from '../ui/tooltip';

/**
 * A prompt box for an AI assistant. The editor never talks to a model: the host passes an `assistant`
 * function that receives the prompt and the scene and returns operations, which are checked and applied as
 * one undo step. See docs/guides/ai-assistant.md.
 */
const bc = useBc();
const { store, ui } = bc;
const prompt = ref('');
const busy = ref(false);
const input = ref<HTMLInputElement | null>(null);
const log = ref<{ id: number; role: 'you' | 'ai' | 'error'; text: string }[]>([]);
let n = 0;
onMounted(() => nextTick(() => input.value?.focus()));

async function send() {
  const text = prompt.value.trim();
  const handler = bc.assistant.value;
  if (!text || !handler || busy.value) return;
  prompt.value = '';
  busy.value = true;
  log.value.push({ id: ++n, role: 'you', text });
  try {
    const res = await handler({ prompt: text, scene: store.toJSON(), selection: [...store.state.selection], catalog: catalog() });
    let line = res.message ?? '';
    if (res.ops?.length) {
      const rep = applyOps(store, res.ops);
      if (rep.created.length) store.select(rep.created);
      line = (line ? line + ' ' : '') + `Applied ${rep.applied} change${rep.applied === 1 ? '' : 's'}.`;
      if (rep.errors.length) log.value.push({ id: ++n, role: 'error', text: rep.errors.slice(0, 4).join(' ') });
      bc.fitAll();
    }
    if (line) log.value.push({ id: ++n, role: 'ai', text: line });
  } catch (e) {
    log.value.push({ id: ++n, role: 'error', text: e instanceof Error ? e.message : 'The assistant failed.' });
  } finally {
    busy.value = false;
    log.value = log.value.slice(-6);
    nextTick(() => input.value?.focus());
  }
}
</script>

<template>
  <div class="animate-pop pointer-events-auto absolute inset-x-0 bottom-4 z-30 mx-auto flex w-[560px] max-w-[92%] flex-col overflow-hidden rounded-xl border border-line bg-raised shadow-pop" role="dialog" aria-label="Ask the assistant">
    <div v-if="log.length" class="bc-scroll flex max-h-44 flex-col gap-1.5 overflow-y-auto border-b border-line px-3.5 py-2.5">
      <div v-for="m in log" :key="m.id" class="text-xs leading-snug" :class="m.role === 'you' ? 'text-ink-3' : m.role === 'error' ? 'text-danger' : 'text-ink'">
        <span class="font-semibold">{{ m.role === 'you' ? 'You' : m.role === 'ai' ? 'Assistant' : 'Problem' }}: </span>{{ m.text }}
      </div>
    </div>
    <form class="flex items-center gap-2 px-3 py-2" @submit.prevent="send">
      <Icon name="sparkles" :size="16" class="shrink-0 text-accent" :class="busy ? 'animate-spin-slow' : ''" />
      <input ref="input" v-model="prompt" type="text" :disabled="busy || bc.readonly.value" placeholder="Ask to build or change something, e.g. add a directional well" class="h-8 min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-3" aria-label="Ask the assistant" @keydown.esc.stop="ui.assistantOpen = false" />
      <Btn variant="solid" type="submit" :disabled="busy || !prompt.trim()" aria-label="Send"><Icon name="send" :size="14" /></Btn>
      <Btn icon v-tip="'Close'" aria-label="Close" @click="ui.assistantOpen = false"><Icon name="x" :size="14" /></Btn>
    </form>
  </div>
</template>
