<script setup lang="ts">
import { computed, ref } from 'vue';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import PropertySection from '../props/PropertySection.vue';
import PropertyNumberSlider from '../props/PropertyNumberSlider.vue';
import PropertyNumber from '../props/PropertyNumber.vue';
import PropertyPaint from '../props/PropertyPaint.vue';
import PropertyColor from '../props/PropertyColor.vue';
import PropertySelect from '../props/PropertySelect.vue';
import PropertyToggle from '../props/PropertyToggle.vue';
import PropertyText from '../props/PropertyText.vue';
import PropertyRow from '../props/PropertyRow.vue';
import { useBc, useGesture } from '../context';
import { getDef, labelOf } from '../../core/registry';
import { describe } from '../../core/bom';
import type { CalcRow, Entity, ParamDef, PartStyle, Params } from '../../core/types';
import type { Paint } from '../../core/paint';
import { partInfo } from '../partInfo';
import { dist } from '../../core/geom';
import { vTip } from '../ui/tooltip';

const bc = useBc();
const { store } = bc;
const st = store.state;
const gesture = useGesture(store);
const ro = bc.readonly;

const sel = computed(() => st.selection.map((id) => store.get(id)).filter((e): e is Entity => !!e));
const one = computed(() => (sel.value.length === 1 ? sel.value[0]! : null));
const def = computed(() => (one.value ? getDef(one.value.type) : null));
const targets = computed(() => (sel.value.length && sel.value.every((e) => e.type === sel.value[0]!.type) ? sel.value : one.value ? [one.value] : []));
const style = computed(() => sel.value[0]?.style ?? {});

/* ---------- parameters, grouped ---------- */
const values = computed<Params>(() => ({ ...(def.value?.defaults ?? {}), ...(targets.value[0]?.params ?? {}) }));
const groups = computed(() => {
  const d = def.value;
  if (!d) return [];
  const out: { title: string; params: ParamDef[] }[] = [];
  for (const p of d.params) {
    if (p.when && !p.when(values.value)) continue;
    const title = p.group ?? 'Dimensions';
    let g = out.find((x) => x.title === title);
    if (!g) out.push((g = { title, params: [] }));
    g.params.push(p);
  }
  return out;
});
function setParam(key: string, v: number | string | boolean) {
  if (ro.value) return;
  store.transact(() => {
    for (const e of targets.value) store.setParams(e.id, { [key]: v });
  });
}
const num = (p: ParamDef) => {
  const v = values.value[p.key];
  return typeof v === 'number' ? v : Number(v) || 0;
};
const defaultOf = (p: ParamDef) => {
  const v = def.value?.defaults[p.key];
  return typeof v === 'number' ? v : undefined;
};
const hasRange = (p: ParamDef) => p.min !== undefined && p.max !== undefined && p.max > p.min;
const stepOf = (p: ParamDef) => p.step ?? (p.max !== undefined && p.min !== undefined && p.max - p.min > 50 ? 1 : 0.05);

/* ---------- position ---------- */
const isPoint = computed(() => def.value?.kind === 'point');
function setPos(patch: Partial<Entity>) {
  if (ro.value || !one.value) return;
  store.update(one.value.id, patch);
}
const lengthOf = computed(() => {
  const e = one.value;
  return e && def.value?.kind === 'linear' && e.points ? dist(e.points[0]!, e.points[1]!) : null;
});

/* ---------- appearance ---------- */
const parts = computed(() => (one.value ? partInfo(store, one.value) : []));
const baseColor = computed(() => parts.value.find((p) => p.material !== 'glass')?.color ?? parts.value[0]?.color ?? '#9aa3af');
function setStyle(patch: Partial<PartStyle>) {
  if (ro.value) return;
  store.setStyle(sel.value.map((e) => e.id), patch);
}
const fill = computed(() => style.value.fill);
const FINISHES = [
  { value: 'custom', label: 'Custom' },
  { value: 'matte', label: 'Matte', r: 0.95, m: 0 },
  { value: 'satin', label: 'Satin', r: 0.55, m: 0 },
  { value: 'gloss', label: 'Gloss', r: 0.15, m: 0 },
  { value: 'brushed', label: 'Brushed metal', r: 0.4, m: 0.9 },
  { value: 'mirror', label: 'Mirror metal', r: 0.06, m: 1 },
];
const finish = computed(() => {
  const s = style.value;
  if (s.roughness === undefined && s.metalness === undefined) return 'default';
  const f = FINISHES.find((x) => x.r === s.roughness && x.m === s.metalness);
  return f?.value ?? 'custom';
});
const finishOptions = computed(() => [{ value: 'default', label: 'Default' }, ...FINISHES.filter((f) => f.value !== 'custom' || finish.value === 'custom')]);
function setFinish(v: string) {
  const f = FINISHES.find((x) => x.value === v);
  if (v === 'default') setStyle({ roughness: undefined, metalness: undefined });
  else if (f && f.r !== undefined) setStyle({ roughness: f.r, metalness: f.m });
}
const styled = computed(() => sel.value.some((e) => e.style && Object.keys(e.style).length));

/* ---------- results ---------- */
const calc = computed<CalcRow[]>(() => {
  const e = one.value, d = def.value;
  if (!e || !d?.calc) return [];
  try {
    void st.rev;
    return d.calc(e, store.ctxFor(e));
  } catch {
    return [];
  }
});
const tone = (t?: string) => (t === 'danger' ? 'text-danger' : t === 'warn' ? 'text-warn' : t === 'ok' ? 'text-ok' : 'text-ink');

/* ---------- scene settings (nothing selected) ---------- */
const settings = computed(() => st.settings);
const hasWells = computed(() => bc.packs.value.some((p) => p.components.some((c) => c.zone === 'subsurface')));
const counts = computed(() => {
  void st.rev;
  const m = new Map<string, number>();
  for (const e of store.list()) m.set(getDef(e.type)?.label ?? e.type, (m.get(getDef(e.type)?.label ?? e.type) ?? 0) + 1);
  return [...m.entries()].map(([k, v]) => `${v} ${k.toLowerCase()}${v > 1 && !k.endsWith('s') ? 's' : ''}`).join(', ');
});

/* ---------- levels ---------- */
const levelRows = computed(() => st.levels.map((l) => ({ ...l, z: store.levelElevation(l.id), count: store.entitiesOnLevel(l.id).length })));
const levelOptions = computed(() => st.levels.map((l) => ({ value: l.id, label: l.name })));
const multiLevel = computed(() => st.levels.length > 1);
const confirmLevel = ref<string | null>(null);
function removeLevel(id: string) {
  if (store.entitiesOnLevel(id).length) confirmLevel.value = id;
  else store.removeLevel(id);
}
function doRemoveLevel() {
  if (confirmLevel.value) store.removeLevel(confirmLevel.value);
  confirmLevel.value = null;
}
function setLevelName(id: string, e: Event) {
  store.renameLevel(id, (e.target as HTMLInputElement).value);
}
function setLevelHeight(id: string, e: Event) {
  const v = parseFloat((e.target as HTMLInputElement).value);
  if (Number.isFinite(v)) store.setLevelHeight(id, v);
  (e.target as HTMLInputElement).value = String(store.levelById(id)?.height ?? '');
}

function rename(e: Event) {
  if (!one.value || ro.value) return;
  const v = (e.target as HTMLInputElement).value.trim();
  store.update(one.value.id, { name: v || undefined });
}
function duplicate() {
  store.select(store.duplicate([...st.selection]));
}
function toggle(key: 'hidden' | 'locked') {
  const on = !sel.value.every((e) => e[key]);
  store.transact(() => {
    for (const e of sel.value) store.update(e.id, { [key]: on ? true : undefined });
  });
}
</script>

<template>
  <div class="bc-scroll min-h-0 flex-1 overflow-y-auto">
    <!-- Nothing selected: scene settings -->
    <template v-if="!sel.length">
      <div class="border-b border-line px-3 py-3">
        <div class="text-[13px] font-semibold text-ink">Scene</div>
        <p class="mt-0.5 text-xs leading-snug text-ink-3">{{ counts || 'Empty. Add components from the Insert tab.' }}</p>
        <p class="mt-1.5 text-xs leading-snug text-ink-3">Select something on the canvas to edit its size, position and colour.</p>
      </div>
      <PropertySection title="Canvas" icon="palette">
        <PropertyPaint label="3D background" :model-value="settings.background" fallback="#e9edf2" hint="Empty follows the light or dark theme." @update:model-value="store.setSettings({ background: $event })" @start="gesture.start" @end="gesture.end" />
        <PropertyPaint label="Ground" :model-value="settings.ground" fallback="#eef0f3" :gradients="false" :alpha="false" hint="A solid ground plane. Empty shows only the grid, or the theme ground when a pool or pond is cut into it." @update:model-value="store.setSettings({ ground: $event as string | undefined })" @start="gesture.start" @end="gesture.end" />
        <PropertyToggle label="Grid" :model-value="st.view.grid" @update:model-value="st.view.grid = $event" />
        <PropertyToggle label="Snapping" :model-value="st.view.snap" @update:model-value="st.view.snap = $event" />
      </PropertySection>
      <PropertySection title="Levels" icon="layers">
        <p class="mb-1 text-xs leading-snug text-ink-3">Each level is a storey. Pick one to edit it in the plan; the level below shows faintly underneath.</p>
        <div v-for="l in levelRows" :key="l.id" class="mb-1 rounded-md" :class="l.id === st.activeLevel ? 'bg-accent-soft' : ''">
          <div v-if="confirmLevel === l.id" class="flex items-center gap-1.5 px-1.5 py-1.5 text-xs text-danger">
            <span class="min-w-0 flex-1 truncate">Delete {{ l.name }} and {{ l.count }} item{{ l.count === 1 ? '' : 's' }}?</span>
            <Btn size="xs" variant="danger" @click="doRemoveLevel">Delete</Btn>
            <Btn size="xs" @click="confirmLevel = null">No</Btn>
          </div>
          <div v-else class="grid grid-cols-[18px_minmax(0,1fr)_58px_26px] items-center gap-1.5 px-1 py-1">
            <button type="button" class="grid h-5 w-5 cursor-pointer place-items-center rounded-full" v-tip="l.id === st.activeLevel ? 'Editing this level' : 'Edit this level'" :aria-label="'Edit ' + l.name" @click="store.setActiveLevel(l.id)">
              <span class="h-2.5 w-2.5 rounded-full border-2" :class="l.id === st.activeLevel ? 'border-accent bg-accent' : 'border-line-strong'" />
            </button>
            <input class="h-7 min-w-0 rounded-ui border border-transparent bg-transparent px-1.5 text-[13px] text-ink hover:border-line focus:border-line-strong focus:bg-sunken" type="text" :value="l.name" :disabled="ro" :aria-label="'Name of ' + l.name" @change="setLevelName(l.id, $event)" />
            <input class="h-7 min-w-0 rounded-ui border border-line bg-sunken px-1.5 text-right text-[13px] tabular-nums text-ink" type="number" min="0.5" max="30" step="0.1" :value="l.height" :disabled="ro" v-tip="`Floor to floor height of ${l.name}, in metres`" :aria-label="'Height of ' + l.name" @change="setLevelHeight(l.id, $event)" />
            <Btn icon size="xs" variant="danger" :disabled="ro || st.levels.length <= 1" v-tip="'Delete this level'" :aria-label="'Delete ' + l.name" @click="removeLevel(l.id)"><Icon name="trash" :size="13" /></Btn>
          </div>
        </div>
        <div v-if="!ro" class="flex gap-1.5 pt-1">
          <Btn variant="outline" class="flex-1" @click="store.addLevel()"><Icon name="plus" :size="14" /> Add level</Btn>
          <Btn variant="outline" class="flex-1" v-tip="{ text: 'Add a level', desc: 'Adds one above the level you are editing and copies its walls, doors and furniture up.' }" @click="store.addLevel({ copy: true })"><Icon name="copy-plus" :size="14" /> Copy floor up</Btn>
        </div>
      </PropertySection>
      <PropertySection v-if="hasWells" title="Wells" icon="drill">
        <PropertyNumberSlider label="Width scale" :model-value="settings.wellScale ?? 30" :min="1" :max="100" :step="1" unit="×" :reset="30" hint="Wells are kilometres deep, so their diameter is drawn wider than true scale below the first 100 m." @update:model-value="store.setSettings({ wellScale: $event })" @start="gesture.start" @end="gesture.end" />
      </PropertySection>
    </template>

    <!-- One or many selected -->
    <template v-else>
      <div class="flex items-start gap-2.5 border-b border-line px-3 py-3">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sunken text-ink-2"><Icon :name="one ? (def?.icon ?? 'box') : 'layers'" :size="18" /></span>
        <div class="min-w-0 flex-1">
          <input v-if="one" :value="labelOf(one)" type="text" class="h-7 w-full rounded-md border border-transparent bg-transparent px-1 text-[13px] font-semibold text-ink hover:border-line focus:border-line-strong focus:bg-sunken" aria-label="Name" :disabled="ro" @change="rename" />
          <div v-else class="px-1 py-1 text-[13px] font-semibold text-ink">{{ sel.length }} selected</div>
          <p class="truncate px-1 text-[11px] text-ink-3">{{ one ? describe(one) : [...new Set(sel.map((e) => getDef(e.type)?.label))].join(', ') }}</p>
        </div>
        <div class="flex shrink-0 items-center">
          <Btn icon :disabled="ro" v-tip="{ text: 'Duplicate', keys: 'Mod+D' }" aria-label="Duplicate" @click="duplicate"><Icon name="copy" :size="15" /></Btn>
          <Btn icon :active="sel.every((e) => e.locked)" :disabled="ro" v-tip="'Lock'" aria-label="Lock" @click="toggle('locked')"><Icon name="lock" :size="15" /></Btn>
          <Btn icon :active="sel.every((e) => e.hidden)" v-tip="'Hide'" aria-label="Hide" @click="toggle('hidden')"><Icon name="eye-off" :size="15" /></Btn>
          <Btn icon variant="danger" :disabled="ro" v-tip="'Delete'" aria-label="Delete" @click="store.remove([...st.selection])"><Icon name="trash" :size="15" /></Btn>
        </div>
      </div>

      <template v-if="def && targets.length">
        <PropertySection v-for="g in groups" :key="g.title" :title="g.title" :icon="g.title === 'Dimensions' ? 'ruler' : undefined">
          <template v-for="p in g.params" :key="p.key">
            <PropertySelect v-if="p.type === 'select'" :label="p.label" :hint="p.hint" :model-value="String(values[p.key])" :options="p.options ?? []" @update:model-value="setParam(p.key, $event)" />
            <PropertyToggle v-else-if="p.type === 'bool'" :label="p.label" :hint="p.hint" :model-value="!!values[p.key]" @update:model-value="setParam(p.key, $event)" />
            <PropertyColor v-else-if="p.type === 'color'" :label="p.label" :hint="p.hint" :model-value="String(values[p.key])" @update:model-value="setParam(p.key, $event)" @start="gesture.start" @end="gesture.end" />
            <PropertyText v-else-if="p.type === 'text'" :label="p.label" :hint="p.hint" :model-value="String(values[p.key] ?? '')" @update:model-value="setParam(p.key, $event)" />
            <PropertyNumberSlider v-else-if="hasRange(p)" :label="p.label" :hint="p.hint" :model-value="num(p)" :min="p.min!" :max="p.max!" :step="stepOf(p)" :unit="p.unit" :reset="defaultOf(p)" @update:model-value="setParam(p.key, $event)" @start="gesture.start" @end="gesture.end" />
            <PropertyNumber v-else :label="p.label" :hint="p.hint" :model-value="num(p)" :step="p.step ?? 0.05" :min="p.min" :max="p.max" :unit="p.unit" @update:model-value="setParam(p.key, $event)" />
          </template>
        </PropertySection>

        <PropertySection v-if="one" title="Position" icon="move">
          <template v-if="isPoint">
            <PropertyNumber label="X" :model-value="one.x" :step="0.05" unit="m" @update:model-value="setPos({ x: $event })" />
            <PropertyNumber label="Y" :model-value="one.y" :step="0.05" unit="m" @update:model-value="setPos({ y: $event })" />
          </template>
          <PropertyRow v-else-if="lengthOf !== null" label="Length"><span class="text-xs text-ink">{{ lengthOf.toFixed(2) }} m</span></PropertyRow>
          <PropertySelect v-if="multiLevel && !one.parentId" label="Level" :model-value="store.levelIdOf(one)" :options="levelOptions" @update:model-value="store.moveToLevel([one.id], $event)" />
          <PropertyNumber :label="def.zLabel ?? 'Elevation'" :hint="multiLevel ? 'Height above the floor of its level.' : undefined" :model-value="one.z" :step="0.05" unit="m" @update:model-value="setPos({ z: $event })" />
          <PropertyNumberSlider v-if="isPoint" label="Rotation" :model-value="one.rotation" :min="0" :max="360" :step="1" unit="°" :reset="0" @update:model-value="setPos({ rotation: $event })" @start="gesture.start" @end="gesture.end" />
        </PropertySection>

        <PropertySection v-if="calc.length" title="Results" icon="gauge">
          <PropertyRow v-for="r in calc" :key="r.label" :label="r.label" :hint="r.note"><span class="ml-auto text-right text-xs font-semibold tabular-nums" :class="tone(r.tone)">{{ r.value }}</span></PropertyRow>
        </PropertySection>
      </template>

      <PropertySection title="Appearance" icon="palette">
        <template #actions>
          <Btn v-if="styled" icon size="xs" v-tip="'Reset to the default look'" aria-label="Reset appearance" @click="store.clearStyle(sel.map((e) => e.id))"><Icon name="rotate-ccw" :size="13" /></Btn>
        </template>
        <PropertyPaint label="Colour" :model-value="fill" :fallback="baseColor" hint="Any colour, or a gradient. Colour single parts in the Parts tab." @update:model-value="setStyle({ fill: $event as Paint | undefined })" @start="gesture.start" @end="gesture.end" />
        <PropertyNumberSlider label="Opacity" :model-value="Math.round((style.opacity ?? 1) * 100)" :min="0" :max="100" :step="1" unit="%" :reset="100" @update:model-value="setStyle({ opacity: $event >= 100 ? undefined : $event / 100 })" @start="gesture.start" @end="gesture.end" />
        <PropertySelect label="Finish" :model-value="finish" :options="finishOptions" @update:model-value="setFinish" />
        <PropertyNumberSlider label="Roughness" :model-value="style.roughness ?? 0.6" :min="0" :max="1" :step="0.01" :reset="0.6" @update:model-value="setStyle({ roughness: $event })" @start="gesture.start" @end="gesture.end" />
        <PropertyNumberSlider label="Metalness" :model-value="style.metalness ?? 0" :min="0" :max="1" :step="0.01" :reset="0" @update:model-value="setStyle({ metalness: $event })" @start="gesture.start" @end="gesture.end" />
      </PropertySection>
    </template>
  </div>
</template>
