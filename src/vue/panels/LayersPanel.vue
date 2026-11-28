<script setup lang="ts">
import { computed } from 'vue';
import Icon from '../ui/Icon.vue';
import { useBc } from '../context';
import { getDef, labelOf } from '../../core/registry';
import { vTip } from '../ui/tooltip';

/** Every component in the scene, in one list: select, hide, lock and rename. */
const bc = useBc();
const { store } = bc;
const st = store.state;

const rows = computed(() => {
  void st.rev;
  return store.list().map((e) => ({ e, def: getDef(e.type), name: labelOf(e), level: store.levelIdOf(e) }));
});
/** With several levels the list is grouped by level, top floor first. With one it is a plain list. */
const groups = computed(() => {
  if (st.levels.length < 2) return [{ id: '', name: '', rows: rows.value }];
  return [...st.levels]
    .reverse()
    .map((l) => ({ id: l.id, name: l.name, rows: rows.value.filter((r) => r.level === l.id) }));
});
function toggle(id: string, key: 'hidden' | 'locked') {
  const e = store.get(id);
  if (e) store.update(id, { [key]: e[key] ? undefined : true });
}
</script>

<template>
  <div class="bc-scroll min-h-0 flex-1 overflow-y-auto p-1.5">
    <p v-if="!rows.length" class="px-3 py-8 text-center text-xs text-ink-3">The scene is empty. Add something from the Insert tab, or import a drawing.</p>
    <template v-for="g in groups" :key="g.id">
      <button
        v-if="g.id"
        type="button"
        class="mt-1 flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-[10px] font-semibold uppercase tracking-wider hover:bg-hover"
        :class="g.id === st.activeLevel ? 'text-accent' : 'text-ink-3'"
        @click="store.setActiveLevel(g.id)"
      >
        <Icon name="layers" :size="12" />
        <span class="flex-1 truncate">{{ g.name }}</span>
        <span class="tabular-nums">{{ g.rows.length }}</span>
      </button>
      <div
        v-for="r in g.rows"
        :key="r.e.id"
        class="group flex h-8 cursor-pointer items-center gap-2 rounded-md pl-2 pr-1 text-xs hover:bg-hover"
        :class="[st.selection.includes(r.e.id) ? 'bg-accent-soft' : '', g.id && g.id !== st.activeLevel ? 'opacity-70' : '']"
        @click="store.select([r.e.id], $event.shiftKey)"
        @pointerenter="st.hover = r.e.id"
        @pointerleave="st.hover = null"
      >
        <span class="grid h-5 w-5 shrink-0 place-items-center rounded text-ink-2"><Icon :name="r.def?.icon ?? 'box'" :size="14" /></span>
        <span class="min-w-0 flex-1 truncate font-medium" :class="r.e.hidden ? 'text-ink-3 line-through' : 'text-ink'">{{ r.name }}</span>
        <button type="button" class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-3 hover:bg-active hover:text-ink" :class="r.e.locked ? '' : 'opacity-0 group-hover:opacity-100'" v-tip="r.e.locked ? 'Unlock' : 'Lock'" :aria-label="r.e.locked ? 'Unlock' : 'Lock'" @click.stop="toggle(r.e.id, 'locked')"><Icon :name="r.e.locked ? 'lock' : 'lock-open'" :size="13" /></button>
        <button type="button" class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-3 hover:bg-active hover:text-ink" :class="r.e.hidden ? '' : 'opacity-0 group-hover:opacity-100'" v-tip="r.e.hidden ? 'Show' : 'Hide'" :aria-label="r.e.hidden ? 'Show' : 'Hide'" @click.stop="toggle(r.e.id, 'hidden')"><Icon :name="r.e.hidden ? 'eye-off' : 'eye'" :size="13" /></button>
      </div>
    </template>
  </div>
</template>
