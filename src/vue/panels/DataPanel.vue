<script setup lang="ts">
import { computed, ref } from 'vue';
import Icon from '../ui/Icon.vue';
import Btn from '../ui/Btn.vue';
import PropertySection from '../props/PropertySection.vue';
import { useBc } from '../context';
import { bomCsv, bomRows } from '../../core/bom';
import { copyText } from '../clipboard';
import { vTip } from '../ui/tooltip';

/** The scene as data: a parts list, the JSON an embedder stores, exports, and a way to load a scene back. */
const bc = useBc();
const { store } = bc;
const st = store.state;

const PREVIEW = 6000;
const json = computed(() => (void st.rev, JSON.stringify(store.toJSON(), null, 2)));
const shown = computed(() => (json.value.length > PREVIEW ? json.value.slice(0, PREVIEW) + `\n… ${json.value.length - PREVIEW} more characters` : json.value));
const rows = computed(() => (void st.rev, bomRows(store)));
const counts = computed(() => {
  const m = new Map<string, number>();
  for (const r of rows.value) m.set(r.label, (m.get(r.label) ?? 0) + 1);
  return [...m.entries()].map(([k, v]) => `${v} × ${k}`).join(' · ');
});

const pasted = ref('');
const fileInput = ref<HTMLInputElement | null>(null);
const feedback = ref<{ kind: 'err' | 'warn' | 'ok'; lines: string[] } | null>(null);

async function copy(text: string, what: string) {
  const ok = await copyText(text);
  bc.toast(ok ? `${what} copied` : 'Could not copy. Select the text and copy it yourself.', ok ? 'ok' : 'error');
}
function loadText(text: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    feedback.value = { kind: 'err', lines: ['That is not valid JSON.'] };
    return;
  }
  const v = store.load(raw);
  if (!v.doc) {
    feedback.value = { kind: 'err', lines: v.errors };
    return;
  }
  feedback.value = v.warnings.length ? { kind: 'warn', lines: ['Loaded, with repairs:', ...v.warnings] } : { kind: 'ok', lines: [`Loaded ${v.doc.entities.length} components.`] };
  pasted.value = '';
  bc.fitAll();
}
async function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  if (f.size > 20_000_000) {
    feedback.value = { kind: 'err', lines: ['That file is larger than 20 MB, which is more than a scene should need.'] };
    return;
  }
  loadText(await f.text());
}
</script>

<template>
  <div class="bc-scroll min-h-0 flex-1 overflow-y-auto">
    <PropertySection title="Parts list" icon="list">
      <p v-if="!rows.length" class="text-xs text-ink-3">Nothing here yet.</p>
      <template v-else>
        <p class="text-xs text-ink-3">{{ counts }}</p>
        <div class="overflow-hidden rounded-lg border border-line">
          <button v-for="r in rows" :key="r.id" type="button" class="flex w-full cursor-pointer flex-col border-b border-line px-2.5 py-1.5 text-left last:border-b-0 hover:bg-hover" :class="st.selection.includes(r.id) ? 'bg-accent-soft' : ''" @click="store.select([r.id])" @pointerenter="st.hover = r.id" @pointerleave="st.hover = null">
            <span class="truncate text-xs font-medium text-ink">{{ r.name }}</span>
            <span class="truncate text-[11px] text-ink-3">{{ r.detail }}</span>
          </button>
        </div>
        <Btn variant="outline" @click="copy(bomCsv(rows), 'Parts list')"><Icon name="copy" :size="13" /> Copy as CSV</Btn>
      </template>
    </PropertySection>

    <PropertySection title="Scene JSON" icon="braces" :open="false">
      <p class="text-xs leading-snug text-ink-3">The whole scene is this one document. Store it, send it to your server, or load it back later. The same JSON renders to a 3D model with no browser at all.</p>
      <div class="relative">
        <pre class="bc-scroll max-h-56 overflow-auto rounded-lg border border-line bg-sunken p-2.5 font-mono text-[11px] leading-snug text-ink-2">{{ shown }}</pre>
        <Btn class="!absolute right-1.5 top-1.5" icon size="xs" variant="soft" v-tip="'Copy the JSON'" aria-label="Copy the JSON" @click="copy(json, 'Scene JSON')"><Icon name="copy" :size="13" /></Btn>
      </div>
    </PropertySection>

    <PropertySection title="Export" icon="download" :open="false">
      <div v-if="bc.downloads.value" class="flex flex-wrap gap-1.5">
        <Btn variant="outline" @click="bc.exportAs('glb')"><Icon name="download" :size="13" /> 3D model (.glb)</Btn>
        <Btn variant="outline" @click="bc.exportAs('obj')"><Icon name="download" :size="13" /> .obj</Btn>
        <Btn variant="outline" @click="bc.exportAs('json')"><Icon name="download" :size="13" /> Scene (.json)</Btn>
      </div>
      <p v-else class="text-xs text-ink-3">Downloads are switched off in this embed. Copy the JSON instead.</p>
    </PropertySection>

    <PropertySection v-if="!bc.readonly.value" title="Load a scene" icon="upload" :open="false">
      <textarea v-model="pasted" rows="4" spellcheck="false" placeholder='{ "schema": "buildcanvas.scene", … }' class="w-full resize-y rounded-ui border border-line bg-sunken p-2 font-mono text-xs text-ink hover:border-line-strong" aria-label="Scene JSON to load" />
      <div class="flex flex-wrap gap-1.5">
        <Btn variant="outline" :disabled="!pasted.trim()" @click="loadText(pasted)">Replace scene with this</Btn>
        <Btn variant="outline" @click="fileInput?.click()"><Icon name="upload" :size="13" /> Open a .json file</Btn>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onFile" />
      </div>
      <p class="text-[11px] text-ink-3">Loading replaces the current scene and clears undo.</p>
      <div v-if="feedback" class="rounded-lg border px-2.5 py-2 text-xs" :class="feedback.kind === 'err' ? 'border-danger/40 bg-danger/10 text-danger' : feedback.kind === 'warn' ? 'border-warn/40 bg-warn/10 text-warn' : 'border-ok/40 bg-ok/10 text-ok'">
        <template v-if="feedback.lines.length === 1">{{ feedback.lines[0] }}</template>
        <template v-else>
          {{ feedback.lines[0] }}
          <ul class="mt-1 list-disc pl-4"><li v-for="(l, i) in feedback.lines.slice(1, 9)" :key="i">{{ l }}</li><li v-if="feedback.lines.length > 9">and {{ feedback.lines.length - 9 }} more</li></ul>
        </template>
      </div>
    </PropertySection>
  </div>
</template>
