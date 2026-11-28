<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import Menu, { type MenuItem } from '../ui/Menu.vue';
import { useBc } from '../context';
import { MAX_LEVELS } from '../../core/levels';
import { vTip } from '../ui/tooltip';

/**
 * The storey list: pick the level to edit, add a level above, or copy a floor up to a new one.
 * The plan shows the level you pick, with a faint ghost of the one below.
 */
const bc = useBc();
const { store } = bc;
const st = store.state;
const readonly = bc.readonly;

const rows = computed(() =>
  st.levels
    .map((l, i) => ({ ...l, i, z: store.levelElevation(l.id), count: store.entitiesOnLevel(l.id).length }))
    .reverse(),
);

const editing = ref<{ id: string; field: 'name' | 'height' } | null>(null);
const draft = ref('');
const input = ref<HTMLInputElement[] | HTMLInputElement | null>(null);

async function startEdit(id: string, field: 'name' | 'height') {
  const l = store.levelById(id);
  if (!l) return;
  editing.value = { id, field };
  draft.value = field === 'name' ? l.name : String(l.height);
  await nextTick();
  const el = Array.isArray(input.value) ? input.value[0] : input.value;
  el?.focus();
  el?.select();
}
function commit() {
  const e = editing.value;
  editing.value = null;
  if (!e) return;
  if (e.field === 'name') store.renameLevel(e.id, draft.value);
  else {
    const h = parseFloat(draft.value);
    if (Number.isFinite(h)) store.setLevelHeight(e.id, h);
  }
}

const full = computed(() => st.levels.length >= MAX_LEVELS);
const addItems = computed<MenuItem[]>(() => [
  { id: 'empty', label: 'Add an empty level above', icon: 'plus', disabled: full.value, run: () => store.addLevel() },
  { id: 'copy', label: 'Copy this floor up to a new level', icon: 'copy-plus', disabled: full.value, run: () => store.addLevel({ copy: true }) },
]);
function rowItems(id: string): MenuItem[] {
  return [
    { id: 'rename', label: 'Rename', icon: 'pencil', run: () => void startEdit(id, 'name') },
    { id: 'height', label: 'Floor to floor height', icon: 'move-vertical', run: () => void startEdit(id, 'height') },
    { id: 'sep', separator: true },
    { id: 'del', label: 'Delete level', icon: 'trash', danger: true, disabled: st.levels.length <= 1, run: () => remove(id) },
  ];
}
/** Asked in the row itself: browser dialogs are blocked in many embeds. */
const confirmId = ref<string | null>(null);
function remove(id: string) {
  if (store.entitiesOnLevel(id).length) confirmId.value = id;
  else store.removeLevel(id);
}
function confirmRemove() {
  if (confirmId.value) store.removeLevel(confirmId.value);
  confirmId.value = null;
}
</script>

<template>
  <div class="pointer-events-auto flex w-[176px] flex-col rounded-lg border border-line bg-raised p-1 shadow-float" role="group" aria-label="Levels" @pointerdown.stop @pointerup.stop @pointermove.stop @dblclick.stop>
    <div class="flex items-center gap-1.5 px-1.5 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-3">
      <Icon name="layers" :size="12" /> Levels
      <span class="flex-1" />
      <Menu v-if="!readonly" :items="addItems" placement="bottom-start">
        <template #trigger="{ toggle }"><Btn size="xs" icon v-tip="'Add a level'" aria-label="Add a level" @click="toggle"><Icon name="plus" :size="14" /></Btn></template>
      </Menu>
    </div>
    <div class="bc-scroll flex max-h-[200px] flex-col gap-px overflow-y-auto">
      <div
        v-for="r in rows"
        :key="r.id"
        class="group flex h-8 items-center gap-1 rounded-md pl-2 pr-0.5 text-[13px]"
        :class="r.id === st.activeLevel ? 'bg-accent-soft text-ink' : 'text-ink-2 hover:bg-hover'"
      >
        <template v-if="confirmId === r.id">
          <span class="min-w-0 flex-1 truncate text-xs text-danger" v-tip="`Delete ${r.name} and the ${r.count} items on it`">Delete {{ r.count }} item{{ r.count === 1 ? '' : 's' }}?</span>
          <Btn size="xs" variant="danger" @click="confirmRemove">Delete</Btn>
          <Btn size="xs" @click="confirmId = null">No</Btn>
        </template>
        <template v-else-if="editing && editing.id === r.id">
          <input
            ref="input"
            v-model="draft"
            class="h-6 min-w-0 flex-1 rounded border border-line-strong bg-sunken px-1.5 text-[13px] text-ink"
            :type="editing.field === 'height' ? 'number' : 'text'"
            :step="editing.field === 'height' ? 0.1 : undefined"
            :aria-label="editing.field === 'height' ? 'Floor to floor height in metres' : 'Level name'"
            @keydown.enter.prevent="commit"
            @keydown.esc.prevent.stop="editing = null"
            @blur="commit"
          />
          <span v-if="editing.field === 'height'" class="pr-1.5 text-[11px] text-ink-3">m</span>
        </template>
        <template v-else>
          <button type="button" class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left" :class="r.id === st.activeLevel ? 'font-semibold' : ''" :aria-current="r.id === st.activeLevel ? 'true' : undefined" v-tip="`${r.name}: floor at +${r.z.toFixed(2)} m, ${r.count} item${r.count === 1 ? '' : 's'}`" @click="store.setActiveLevel(r.id)" @dblclick="!readonly && startEdit(r.id, 'name')">
            <span class="truncate">{{ r.name }}</span>
          </button>
          <span class="shrink-0 pr-0.5 text-[10px] tabular-nums text-ink-3">{{ r.z.toFixed(1) }}</span>
          <Menu v-if="!readonly" :items="rowItems(r.id)">
            <template #trigger="{ toggle }"><Btn size="xs" icon class="opacity-0 focus-visible:opacity-100 group-hover:opacity-100" v-tip="'Level options'" aria-label="Level options" @click="toggle"><Icon name="ellipsis" :size="14" /></Btn></template>
          </Menu>
        </template>
      </div>
    </div>
  </div>
</template>
