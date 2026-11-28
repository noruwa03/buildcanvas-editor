<script setup lang="ts">
import { computed } from 'vue';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import { useBc } from '../context';
import { getDef, labelOf } from '../../core/registry';
import { vTip } from '../ui/tooltip';

/** A small bar that follows the selection: rotate, duplicate, delete. Shown in both canvases. */
const bc = useBc();
const { store } = bc;
const st = store.state;

const picked = computed(() => st.selection.map((id) => store.get(id)).filter((e): e is NonNullable<typeof e> => !!e));
const movable = computed(() => picked.value.filter((e) => !e.locked && getDef(e.type)?.kind !== 'hosted').map((e) => e.id));
const label = computed(() => (picked.value.length === 1 ? labelOf(picked.value[0]!) : `${picked.value.length} selected`));

const rotate = (deg: number) => store.rotateBy(movable.value, deg);
function duplicate() {
  const made = store.duplicate([...st.selection]);
  if (made.length) store.select(made);
}
const remove = () => store.remove(st.selection.filter((id) => !store.get(id)?.locked));
</script>

<template>
  <div v-if="picked.length && !bc.readonly.value" class="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-line bg-raised p-0.5 shadow-float" role="toolbar" aria-label="Selection" @pointerdown.stop @pointerup.stop @pointermove.stop @dblclick.stop>
    <span class="max-w-[150px] truncate px-2 text-xs font-medium text-ink">{{ label }}</span>
    <span class="mx-0.5 h-4 w-px bg-line" />
    <Btn icon v-tip="{ text: 'Rotate 90° anticlockwise', keys: 'Shift+R' }" aria-label="Rotate anticlockwise" :disabled="!movable.length" @click="rotate(-90)"><Icon name="rotate-ccw" /></Btn>
    <Btn icon v-tip="{ text: 'Rotate 90° clockwise', keys: 'R' }" aria-label="Rotate clockwise" :disabled="!movable.length" @click="rotate(90)"><Icon name="rotate-cw" /></Btn>
    <Btn icon v-tip="{ text: 'Duplicate', keys: 'Mod+D' }" aria-label="Duplicate" @click="duplicate"><Icon name="copy" /></Btn>
    <Btn icon variant="danger" v-tip="{ text: 'Delete', keys: 'Del' }" aria-label="Delete" @click="remove"><Icon name="trash" /></Btn>
  </div>
</template>
