<script setup lang="ts">
import { computed, ref } from 'vue';
import { useBc, type ThemeChoice } from '../context';
import Btn from '../ui/Btn.vue';
import Icon from '../ui/Icon.vue';
import Segmented from '../ui/Segmented.vue';
import PropertySection from '../props/PropertySection.vue';
import PropertyColor from '../props/PropertyColor.vue';
import PropertyNumberSlider from '../props/PropertyNumberSlider.vue';
import PropertySelect from '../props/PropertySelect.vue';
import { vTip } from '../ui/tooltip';
import {
  COLOR_KEYS, COLOR_LABELS, DEFAULT_COLORS, DEFAULT_FONT, DEFAULT_RADIUS, FONTS, PRESETS, isDefaultTheme, matchPreset, withPreset,
  type ColorKey, type ThemeTokens,
} from '../../core/theme';

/**
 * The theme editor. It floats over the editor, so the change is visible while you make it. It edits the
 * light and the dark theme separately (the one in use is shown), and the result is remembered by the
 * editor, emitted as `update:themeTokens`, and can be copied as JSON for the host app.
 */
const bc = useBc();
const mode = computed<'light' | 'dark'>(() => (bc.dark.value ? 'dark' : 'light'));
const tokens = computed<ThemeTokens>(() => bc.themeTokens.value);
const isDefault = computed(() => isDefaultTheme(tokens.value));
const active = computed(() => matchPreset(tokens.value));
const fontLocked = computed(() => bc.fontLocked.value);

const colorOf = (k: ColorKey) => tokens.value[mode.value]?.[k] ?? DEFAULT_COLORS[mode.value][k];
function setColor(k: ColorKey, v: string) {
  const cur = tokens.value;
  bc.setThemeTokens({ ...cur, [mode.value]: { ...(cur[mode.value] ?? {}), [k]: v } });
}
function resetColors() {
  const { [mode.value]: _drop, ...rest } = tokens.value;
  void _drop;
  bc.setThemeTokens(rest);
}
const hasModeColors = computed(() => Object.keys(tokens.value[mode.value] ?? {}).length > 0);

const swatch = (id: string, k: ColorKey) => PRESETS.find((p) => p.id === id)?.tokens[mode.value]?.[k] ?? DEFAULT_COLORS[mode.value][k];

const radius = computed(() => tokens.value.radius ?? DEFAULT_RADIUS);
const font = computed(() => tokens.value.font ?? DEFAULT_FONT);

const json = computed(() => JSON.stringify(tokens.value, null, 2));
const showJson = ref(false);
async function copy() {
  try {
    await navigator.clipboard.writeText(json.value);
    bc.toast('Theme copied', 'ok');
  } catch {
    showJson.value = true;
    bc.toast('Select the text and copy it', 'info');
  }
}
const modes: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'System', icon: 'monitor' },
];
</script>

<template>
  <div
    class="absolute right-3 top-12 z-40 flex max-h-[calc(100%-4rem)] w-[304px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-lg border border-line bg-raised shadow-pop"
    role="dialog"
    aria-label="Theme"
    @keydown.esc.stop="bc.ui.themeOpen = false"
  >
    <header class="flex h-10 shrink-0 items-center gap-1 border-b border-line pl-3 pr-1.5">
      <Icon name="palette" :size="15" class="text-ink-2" />
      <span class="flex-1 text-[13px] font-semibold text-ink">Theme</span>
      <Btn icon v-tip="'Back to the default theme'" aria-label="Reset the theme" :disabled="isDefault" @click="bc.setThemeTokens({})"><Icon name="rotate-ccw" :size="14" /></Btn>
      <Btn icon v-tip="'Close'" aria-label="Close the theme editor" @click="bc.ui.themeOpen = false"><Icon name="x" :size="15" /></Btn>
    </header>

    <div class="bc-scroll min-h-0 flex-1 overflow-y-auto">
      <div class="border-b border-line px-3 py-3">
        <Segmented full label="Mode" :model-value="bc.themeChoice.value" :options="modes" @update:model-value="bc.setTheme($event as ThemeChoice)" />
      </div>

      <div class="border-b border-line px-3 py-3">
        <p class="mb-2 text-xs font-semibold text-ink">Presets</p>
        <div class="grid grid-cols-4 gap-1.5" role="group" aria-label="Theme presets">
          <button
            v-for="p in PRESETS"
            :key="p.id"
            type="button"
            class="group flex cursor-pointer flex-col items-stretch gap-1 rounded-ui border p-1 text-[11px] hover:bg-hover"
            :class="active === p.id ? 'border-accent bg-accent-soft' : 'border-line'"
            :aria-pressed="active === p.id"
            v-tip="p.label"
            @click="bc.setThemeTokens(withPreset(tokens, p.id))"
          >
            <span class="flex h-6 overflow-hidden rounded-[4px] border border-line">
              <span class="flex-1" :style="{ background: swatch(p.id, 'surface') }" />
              <span class="flex-1" :style="{ background: swatch(p.id, 'sky') }" />
              <span class="w-2.5" :style="{ background: swatch(p.id, 'accent') }" />
            </span>
            <span class="truncate text-center text-ink-2 group-hover:text-ink">{{ p.label }}</span>
          </button>
        </div>
      </div>

      <PropertySection :title="`Colours, ${mode} theme`" icon="palette">
        <PropertyColor v-for="k in COLOR_KEYS" :key="k" :label="COLOR_LABELS[k].label" :model-value="colorOf(k)" :alpha="false" :hint="COLOR_LABELS[k].hint" @update:model-value="setColor(k, $event)" />
        <div class="flex items-center justify-between pt-1">
          <span class="text-[11px] text-ink-3">Switch the mode above to style the other theme.</span>
          <Btn size="xs" :disabled="!hasModeColors" @click="resetColors">Reset</Btn>
        </div>
      </PropertySection>

      <PropertySection title="Shape and type" icon="blend">
        <PropertyNumberSlider label="Corner radius" :model-value="radius" :min="0" :max="16" :step="0.5" unit="px" :reset="DEFAULT_RADIUS" @update:model-value="bc.setThemeTokens({ ...tokens, radius: $event })" />
        <PropertySelect
          label="Font"
          :model-value="font"
          :options="Object.entries(FONTS).map(([value, f]) => ({ value, label: f.label }))"
          :hint="fontLocked ? 'The host app has set the font, so this choice has no effect.' : 'Satoshi loads from Fontshare. If it cannot load, the system font is used.'"
          @update:model-value="bc.setThemeTokens({ ...tokens, font: $event })"
        />
      </PropertySection>

      <PropertySection title="Use in your app" icon="braces" :open="false">
        <p class="text-[11px] leading-snug text-ink-3">Pass this as the <code class="font-mono">themeTokens</code> prop so every visitor gets your theme.</p>
        <textarea class="h-32 w-full resize-none rounded-ui border border-line bg-sunken p-2 font-mono text-[11px] text-ink" readonly spellcheck="false" aria-label="Theme as JSON" :value="json" @focus="($event.target as HTMLTextAreaElement).select()" />
        <Btn variant="outline" @click="copy"><Icon name="copy" :size="14" />Copy JSON</Btn>
      </PropertySection>
    </div>
  </div>
</template>
