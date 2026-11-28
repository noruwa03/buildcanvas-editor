<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import Icon from '../ui/Icon.vue';
import Popover from '../ui/Popover.vue';
import PaintEditor from '../props/PaintEditor.vue';
import PropertyNumberSlider from '../props/PropertyNumberSlider.vue';
import { useBc, useGesture } from '../context';
import { getDef, labelOf } from '../../core/registry';
import { paintCss } from '../../core/paint';
import type { Paint } from '../../core/paint';
import { lookOf } from '../../core/style';
import type { PartStyle } from '../../core/types';
import { partInfo } from '../partInfo';
import { describe } from '../../core/bom';
import { vTip } from '../ui/tooltip';

/** The separate parts of the selected component: hide, find in 3D, and give each its own colour and finish. */
const bc = useBc();
const { store } = bc;
const st = store.state;
const gesture = useGesture(store);

const one = computed(() => (st.selection.length === 1 ? store.get(st.selection[0]!) ?? null : null));
const parts = computed(() => (one.value ? partInfo(store, one.value) : []));
const open = reactive(new Set<string>());
const pop = ref<string | null>(null);
const anchors = reactive<Record<string, HTMLElement | null>>({});

const look = (name: string) => lookOf(one.value?.style, name);
const overridden = (name: string) => !!one.value?.style?.parts?.[name];
const shown = (name: string, base: string) => {
  const f = look(name).fill;
  return f !== undefined ? paintCss(f) : base;
};
const hidden = (name: string) => st.hiddenParts.includes(`${one.value?.id}|${name}`);
function set(name: string, patch: Partial<PartStyle>) {
  if (one.value && !bc.readonly.value) store.setPartStyle(one.value.id, name, patch);
}
function reset(name: string) {
  if (one.value) store.setPartStyle(one.value.id, name, { fill: undefined, opacity: undefined, roughness: undefined, metalness: undefined });
}
function toggle(name: string) {
  if (open.has(name)) open.delete(name);
  else open.add(name);
}

const rows = computed(() => {
  void st.rev;
  return store.list().map((e) => ({ id: e.id, name: labelOf(e), detail: describe(e) }));
});
</script>

<template>
  <div class="bc-scroll min-h-0 flex-1 overflow-y-auto">
    <template v-if="one">
      <div class="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <Icon :name="getDef(one.type)?.icon ?? 'box'" :size="16" class="text-ink-2" />
        <div class="min-w-0 flex-1">
          <div class="truncate text-[13px] font-semibold text-ink">{{ labelOf(one) }}</div>
          <div class="text-[11px] text-ink-3">{{ parts.length }} part{{ parts.length === 1 ? '' : 's' }}. Hover to find one in 3D.</div>
        </div>
      </div>
      <div v-for="p in parts" :key="p.name" class="border-b border-line">
        <div class="group flex h-9 items-center gap-1.5 pl-2 pr-1.5" :class="hidden(p.name) ? 'opacity-50' : ''" @pointerenter="st.hoverPart = { id: one.id, part: p.name }" @pointerleave="st.hoverPart = null">
          <button type="button" class="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-ink-3 hover:bg-hover hover:text-ink" :aria-expanded="open.has(p.name)" :aria-label="'Finish options for ' + p.name" @click="toggle(p.name)"><Icon name="chevron-right" :size="13" class="transition-transform" :class="open.has(p.name) ? 'rotate-90' : ''" /></button>
          <button
            :ref="(el) => (anchors[p.name] = el as HTMLElement | null)"
            type="button"
            class="bc-checker relative h-5 w-7 shrink-0 cursor-pointer overflow-hidden rounded border border-line-strong"
            v-tip="'Colour of ' + p.name"
            :aria-label="'Colour of ' + p.name"
            @click="pop = pop === p.name ? null : p.name"
          ><span class="absolute inset-0" :style="{ background: shown(p.name, p.color) }" /></button>
          <span class="min-w-0 flex-1 truncate text-xs font-medium text-ink">{{ p.name }}</span>
          <span v-if="overridden(p.name)" class="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" v-tip="'Has its own look'" />
          <button v-if="overridden(p.name)" type="button" class="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-ink-3 opacity-0 hover:bg-hover hover:text-ink group-hover:opacity-100" v-tip="'Back to the component\'s look'" aria-label="Reset this part" @click="reset(p.name)"><Icon name="rotate-ccw" :size="12" /></button>
          <button type="button" class="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-ink-3 hover:bg-hover hover:text-ink" v-tip="hidden(p.name) ? 'Show this part' : 'Hide this part'" :aria-label="(hidden(p.name) ? 'Show ' : 'Hide ') + p.name" @click="store.togglePart(one.id, p.name)"><Icon :name="hidden(p.name) ? 'eye-off' : 'eye'" :size="14" /></button>
          <Popover :open="pop === p.name" :anchor="anchors[p.name] ?? null" placement="left-start" @update:open="pop = $event ? p.name : null">
            <PaintEditor :model-value="look(p.name).fill" :fallback="p.color" @update:model-value="set(p.name, { fill: $event as Paint | undefined })" @start="gesture.start" @end="gesture.end" />
          </Popover>
        </div>
        <div v-if="open.has(p.name)" class="flex flex-col gap-1.5 bg-sunken/60 px-3 pb-3 pt-1">
          <PropertyNumberSlider label="Opacity" :model-value="Math.round((look(p.name).opacity ?? 1) * 100)" :min="0" :max="100" :step="1" unit="%" :reset="100" @update:model-value="set(p.name, { opacity: $event >= 100 ? undefined : $event / 100 })" @start="gesture.start" @end="gesture.end" />
          <PropertyNumberSlider label="Roughness" :model-value="look(p.name).roughness ?? 0.6" :min="0" :max="1" :step="0.01" :reset="0.6" @update:model-value="set(p.name, { roughness: $event })" @start="gesture.start" @end="gesture.end" />
          <PropertyNumberSlider label="Metalness" :model-value="look(p.name).metalness ?? 0" :min="0" :max="1" :step="0.01" :reset="0" @update:model-value="set(p.name, { metalness: $event })" @start="gesture.start" @end="gesture.end" />
        </div>
      </div>
    </template>

    <template v-else>
      <div class="px-3 py-3">
        <div class="text-[13px] font-semibold text-ink">Parts</div>
        <p class="mt-0.5 text-xs leading-snug text-ink-3">{{ st.selection.length > 1 ? 'Select a single component to see and colour its parts.' : 'Select a component to see its separate parts, hide them, and give each its own colour.' }}</p>
      </div>
      <div class="px-1.5 pb-3">
        <div v-for="r in rows" :key="r.id" class="flex h-9 cursor-pointer flex-col justify-center rounded-md px-2 hover:bg-hover" @click="store.select([r.id])" @pointerenter="st.hover = r.id" @pointerleave="st.hover = null">
          <span class="truncate text-xs font-medium text-ink">{{ r.name }}</span>
          <span class="truncate text-[11px] text-ink-3">{{ r.detail }}</span>
        </div>
      </div>
    </template>
  </div>
</template>
