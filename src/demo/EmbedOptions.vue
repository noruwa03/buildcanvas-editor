<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import Icon from '../vue/ui/Icon.vue';
import Btn from '../vue/ui/Btn.vue';
import Segmented from '../vue/ui/Segmented.vue';
import Switch from '../vue/ui/Switch.vue';
import { copyText } from '../vue/clipboard';
import { vTip } from '../vue/ui/tooltip';

/**
 * What a visitor to an embedding site sees: which views, which panels, whether they can edit. Change them here and the editor
 * behind follows, then copy the matching <build-canvas> tag for your own page.
 */
export interface EmbedState {
  view: 'any' | 'plan' | 'split' | '3d';
  insert: boolean;
  detail: boolean;
  topBar: boolean;
  readonly: boolean;
  autosave: boolean;
}
const props = defineProps<{ modelValue: EmbedState; starter: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: EmbedState] }>();
const set = <K extends keyof EmbedState>(key: K, value: EmbedState[K]) => emit('update:modelValue', { ...props.modelValue, [key]: value });

const views = [
  { value: 'any', label: 'Any' },
  { value: 'plan', label: 'Plan' },
  { value: 'split', label: 'Plan + 3D' },
  { value: '3d', label: '3D' },
];
const rows = [
  { key: 'insert', label: 'Insert panel', hint: 'Components to drag in' },
  { key: 'detail', label: 'Details panel', hint: 'Look, size and data of the selection' },
  { key: 'topBar', label: 'Top bar', hint: 'Undo, theme, export and the view switch' },
  { key: 'autosave', label: 'Autosave', hint: 'Keep visitors’ changes for 30 days' },
] as const;

const code = computed(() => {
  const o = props.modelValue;
  const attrs: string[] = [];
  if (props.starter) attrs.push(`starter="${props.starter}"`);
  if (o.view !== 'any') attrs.push(`layouts="${o.view}"`);
  if (!o.insert) attrs.push('insert-panel="off"');
  if (!o.detail) attrs.push('detail-panel="off"');
  if (!o.topBar) attrs.push('top-bar="off"');
  if (o.readonly) attrs.push('readonly');
  if (!o.autosave) attrs.push('autosave="false"');
  attrs.push('style="display:block;height:560px"');
  return `<script type="module" src="./standalone.js"><\/script>\n\n<build-canvas\n  ${attrs.join('\n  ')}\n></build-canvas>`;
});

const open = ref(false);
const wrap = ref<HTMLElement | null>(null);
const copied = ref(false);
let copiedTimer = 0;
async function copy() {
  if (!(await copyText(code.value))) return;
  copied.value = true;
  window.clearTimeout(copiedTimer);
  copiedTimer = window.setTimeout(() => (copied.value = false), 1600);
}
function onDocDown(e: PointerEvent) {
  if (!e.composedPath().includes(wrap.value as EventTarget)) open.value = false;
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) (e.stopPropagation(), (open.value = false));
}
watch(open, (o) => {
  if (o) document.addEventListener('pointerdown', onDocDown, true);
  else document.removeEventListener('pointerdown', onDocDown, true);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocDown, true);
  window.clearTimeout(copiedTimer);
});
</script>

<template>
  <div ref="wrap" class="relative" @keydown="onKey">
    <Btn variant="outline" size="md" :active="open" aria-haspopup="dialog" :aria-expanded="open" v-tip="{ text: 'Embed options', desc: 'Try what visitors to your site would see, then copy the code.' }" @click="open = !open">
      <Icon name="app-window" :size="15" />
      <span class="hidden sm:inline">Embed</span>
    </Btn>

    <div v-if="open" class="animate-pop absolute right-0 top-full z-[60] mt-1.5 w-[360px] max-w-[calc(100vw-20px)] overflow-hidden rounded-xl border border-line bg-raised shadow-pop" role="dialog" aria-label="Embed options">
      <div class="border-b border-line px-3.5 pb-2.5 pt-3">
        <div class="text-[13px] font-semibold text-ink">Embed options</div>
        <div class="mt-0.5 text-xs leading-snug text-ink-3">Set what visitors to your site can see and do. The editor behind follows as you change them.</div>
      </div>

      <div class="space-y-3 px-3.5 py-3">
        <div>
          <div class="mb-1.5 text-xs font-semibold text-ink">View</div>
          <Segmented :model-value="modelValue.view" :options="views" full label="View" @update:model-value="set('view', $event as EmbedState['view'])" />
          <div class="mt-1.5 text-[11px] leading-snug text-ink-3">{{ modelValue.view === 'any' ? 'Visitors can switch between plan, plan and 3D, and 3D.' : 'The view is locked and the switch is hidden.' }}</div>
        </div>

        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-ink">View only</div>
            <div class="text-[11px] leading-snug text-ink-3">Visitors can look around but not edit</div>
          </div>
          <Switch :model-value="modelValue.readonly" label="View only" @update:model-value="set('readonly', $event)" />
        </div>
        <div v-for="r in rows" :key="r.key" class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-ink">{{ r.label }}</div>
            <div class="text-[11px] leading-snug text-ink-3">{{ r.hint }}</div>
          </div>
          <Switch :model-value="modelValue[r.key]" :label="r.label" @update:model-value="set(r.key, $event)" />
        </div>
      </div>

      <div class="border-t border-line bg-sunken px-3.5 pb-3 pt-2.5">
        <div class="mb-1.5 flex items-center justify-between">
          <span class="text-xs font-semibold text-ink">Code for your page</span>
          <Btn size="xs" variant="outline" @click="copy"><Icon :name="copied ? 'check' : 'copy'" :size="12" />{{ copied ? 'Copied' : 'Copy' }}</Btn>
        </div>
        <pre class="bc-scroll max-h-[150px] overflow-auto rounded-md border border-line bg-raised p-2 font-mono text-[11px] leading-[1.5] text-ink-2">{{ code }}</pre>
      </div>
    </div>
  </div>
</template>
