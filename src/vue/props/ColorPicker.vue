<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import Icon from '../ui/Icon.vue';
import { type HSVA, type RGBA, hslToRgb, hsvToRgb, parseColor, rgbToHsl, rgbToHsv, toHex, toHex6 } from '../../core/color';
import { PRESET_ROWS, recentColors, rememberColor } from './recent';
import { vTip } from '../ui/tooltip';

/**
 * A full colour picker: saturation/brightness pad, hue and opacity sliders, HEX / RGB / HSL / HSB inputs,
 * an eyedropper where the browser has one, recent colours and starting swatches. Any colour can be made.
 * It edits a CSS colour string and emits '#rrggbb' (or '#rrggbbaa' when the colour is see-through).
 */
const props = withDefaults(defineProps<{ modelValue: string; alpha?: boolean; presets?: boolean }>(), { alpha: true, presets: true });
const emit = defineEmits<{ 'update:modelValue': [value: string]; start: []; end: [] }>();

const mode = ref<'hex' | 'rgb' | 'hsl' | 'hsb'>('hex');
const initial = ref(props.modelValue);
const hsv = reactive<HSVA>({ h: 0, s: 0, v: 0, a: 1 });
let lastEmitted = '';

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

function syncFrom(value: string) {
  const c = parseColor(value) ?? { r: 0, g: 0, b: 0, a: 1 };
  const n = rgbToHsv(c);
  // Greys and black have no hue of their own; keep the one the person was on so the pad does not jump.
  if (n.s < 0.4 || n.v < 0.4) n.h = hsv.h;
  Object.assign(hsv, { h: n.h, s: n.s, v: n.v, a: props.alpha ? n.a : 1 });
}
watch(() => props.modelValue, (v) => { if (v !== lastEmitted) syncFrom(v); }, { immediate: true });

const rgb = computed<RGBA>(() => hsvToRgb(hsv));
const hex = computed(() => (props.alpha ? toHex(rgb.value) : toHex6(rgb.value)));
const hex6 = computed(() => toHex6(rgb.value));
const hsl = computed(() => rgbToHsl(rgb.value));

function push() {
  const v = hex.value;
  lastEmitted = v;
  emit('update:modelValue', v);
}
function setRgb(p: Partial<RGBA>) {
  const c = { ...rgb.value, ...p };
  const n = rgbToHsv({ r: clamp(c.r, 0, 255), g: clamp(c.g, 0, 255), b: clamp(c.b, 0, 255), a: clamp(c.a, 0, 1) });
  if (n.s < 0.4 || n.v < 0.4) n.h = hsv.h;
  Object.assign(hsv, n);
  push();
  rememberColor(hex.value);
}
function setHsl(p: { h?: number; s?: number; l?: number; a?: number }) {
  const cur = hsl.value;
  const c = hslToRgb({ h: clamp(p.h ?? cur.h, 0, 360), s: clamp(p.s ?? cur.s, 0, 100), l: clamp(p.l ?? cur.l, 0, 100), a: clamp(p.a ?? cur.a, 0, 1) });
  setRgb(c);
}
function setHsb(p: { h?: number; s?: number; v?: number; a?: number }) {
  Object.assign(hsv, { h: clamp(p.h ?? hsv.h, 0, 360), s: clamp(p.s ?? hsv.s, 0, 100), v: clamp(p.v ?? hsv.v, 0, 100), a: clamp(p.a ?? hsv.a, 0, 1) });
  push();
  rememberColor(hex.value);
}
function setAny(text: string) {
  const c = parseColor(text);
  if (!c) return false;
  if (!props.alpha) c.a = 1;
  setRgb(c);
  return true;
}

/* ---- dragging on the pad and sliders ---- */
type Track = (e: PointerEvent, r: DOMRect) => void;
function track(e: PointerEvent, handler: Track) {
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  emit('start');
  const run = (ev: PointerEvent) => handler(ev, el.getBoundingClientRect());
  const up = () => {
    el.removeEventListener('pointermove', run);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    rememberColor(hex.value);
    emit('end');
  };
  el.addEventListener('pointermove', run);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  run(e);
}
const onPad: Track = (e, r) => {
  hsv.s = clamp(((e.clientX - r.left) / r.width) * 100, 0, 100);
  hsv.v = clamp((1 - (e.clientY - r.top) / r.height) * 100, 0, 100);
  push();
};
const onHue: Track = (e, r) => {
  hsv.h = clamp(((e.clientX - r.left) / r.width) * 360, 0, 359.999);
  push();
};
const onAlpha: Track = (e, r) => {
  hsv.a = Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * 100) / 100;
  push();
};
function key(e: KeyboardEvent, what: 'pad' | 'hue' | 'alpha') {
  const big = e.shiftKey ? 10 : 1;
  const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
  if (!dir) return;
  e.preventDefault();
  if (what === 'hue') hsv.h = clamp(hsv.h + dir * big * 2, 0, 359.999);
  else if (what === 'alpha') hsv.a = clamp(hsv.a + (dir * big) / 100, 0, 1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') hsv.s = clamp(hsv.s + dir * big, 0, 100);
  else hsv.v = clamp(hsv.v + dir * big, 0, 100);
  push();
}

const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;
async function pickScreen() {
  try {
    const Dropper = (window as unknown as { EyeDropper: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
    emit('start');
    const r = await new Dropper().open();
    setAny(r.sRGBHex);
  } catch {
    /* cancelled */
  } finally {
    emit('end');
  }
}

function pickSwatch(c: string) {
  emit('start');
  setAny(c);
  emit('end');
}

const hexText = ref('');
watch(hex, (h) => (hexText.value = h.toUpperCase()), { immediate: true });
function commitHex() {
  if (!setAny(hexText.value)) hexText.value = hex.value.toUpperCase();
}

const fields = computed(() => {
  const c = rgb.value, l = hsl.value;
  const A = { k: 'A', v: Math.round(hsv.a * 100), max: 100, set: (n: number) => (mode.value === 'hsb' ? setHsb({ a: n / 100 }) : mode.value === 'hsl' ? setHsl({ a: n / 100 }) : setRgb({ a: n / 100 })) };
  const base =
    mode.value === 'rgb'
      ? [
          { k: 'R', v: Math.round(c.r), max: 255, set: (n: number) => setRgb({ r: n }) },
          { k: 'G', v: Math.round(c.g), max: 255, set: (n: number) => setRgb({ g: n }) },
          { k: 'B', v: Math.round(c.b), max: 255, set: (n: number) => setRgb({ b: n }) },
        ]
      : mode.value === 'hsl'
        ? [
            { k: 'H', v: Math.round(l.h), max: 360, set: (n: number) => setHsl({ h: n }) },
            { k: 'S', v: Math.round(l.s), max: 100, set: (n: number) => setHsl({ s: n }) },
            { k: 'L', v: Math.round(l.l), max: 100, set: (n: number) => setHsl({ l: n }) },
          ]
        : [
            { k: 'H', v: Math.round(hsv.h), max: 360, set: (n: number) => setHsb({ h: n }) },
            { k: 'S', v: Math.round(hsv.s), max: 100, set: (n: number) => setHsb({ s: n }) },
            { k: 'B', v: Math.round(hsv.v), max: 100, set: (n: number) => setHsb({ v: n }) },
          ];
  return props.alpha ? [...base, A] : base;
});
function onField(f: { max: number; set: (n: number) => void }, e: Event) {
  const input = e.target as HTMLInputElement;
  const n = parseFloat(input.value);
  if (Number.isFinite(n)) f.set(clamp(n, 0, f.max));
  else input.value = '';
}

const checker = 'bc-checker';
</script>

<template>
  <div class="flex w-[248px] select-none flex-col gap-3 p-3">
    <div
      class="relative h-[150px] w-full cursor-crosshair touch-none rounded-md"
      :style="{ background: `hsl(${hsv.h} 100% 50%)` }"
      role="slider"
      tabindex="0"
      aria-label="Saturation and brightness"
      :aria-valuetext="`Saturation ${Math.round(hsv.s)}%, brightness ${Math.round(hsv.v)}%`"
      @pointerdown.prevent="track($event, onPad)"
      @keydown="key($event, 'pad')"
    >
      <div class="absolute inset-0 rounded-md" style="background: linear-gradient(to right, #fff, rgb(255 255 255 / 0))" />
      <div class="absolute inset-0 rounded-md" style="background: linear-gradient(to top, #000, rgb(0 0 0 / 0))" />
      <span
        class="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.45),0_1px_3px_rgb(0_0_0/0.4)]"
        :style="{ left: hsv.s + '%', top: 100 - hsv.v + '%', background: hex6 }"
      />
    </div>

    <div class="flex items-center gap-2.5">
      <div class="flex min-w-0 flex-1 flex-col gap-2.5">
        <div
          class="relative h-3 w-full cursor-pointer touch-none rounded-full"
          style="background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
          role="slider"
          tabindex="0"
          aria-label="Hue"
          :aria-valuenow="Math.round(hsv.h)"
          aria-valuemin="0"
          aria-valuemax="360"
          @pointerdown.prevent="track($event, onHue)"
          @keydown="key($event, 'hue')"
        >
          <span class="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.45)]" :style="{ left: (hsv.h / 360) * 100 + '%', background: `hsl(${hsv.h} 100% 50%)` }" />
        </div>
        <div
          v-if="alpha"
          class="relative h-3 w-full cursor-pointer touch-none rounded-full"
          :class="checker"
          role="slider"
          tabindex="0"
          aria-label="Opacity"
          :aria-valuenow="Math.round(hsv.a * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
          @pointerdown.prevent="track($event, onAlpha)"
          @keydown="key($event, 'alpha')"
        >
          <span class="absolute inset-0 rounded-full" :style="{ background: `linear-gradient(to right, rgb(${rgb.r} ${rgb.g} ${rgb.b} / 0), rgb(${rgb.r} ${rgb.g} ${rgb.b}))` }" />
          <span class="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.45)]" :style="{ left: hsv.a * 100 + '%', background: hex6 }" />
        </div>
      </div>
      <button v-if="hasEyeDropper" type="button" class="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-ui text-ink-2 hover:bg-hover hover:text-ink" v-tip="'Pick a colour from the screen'" aria-label="Pick a colour from the screen" @click="pickScreen"><Icon name="pipette" :size="15" /></button>
      <div class="flex shrink-0 overflow-hidden rounded-md border border-line-strong" :class="checker" v-tip="'New colour, and the colour you started with (click to go back)'">
        <span class="h-7 w-5" :style="{ background: hex }" />
        <button type="button" class="h-7 w-5 cursor-pointer" :style="{ background: initial }" aria-label="Go back to the starting colour" @click="pickSwatch(initial)" />
      </div>
    </div>

    <div class="flex flex-col gap-1.5">
      <div class="flex gap-0.5 rounded-ui bg-sunken p-0.5" role="group" aria-label="Colour format">
        <button v-for="m in (['hex', 'rgb', 'hsl', 'hsb'] as const)" :key="m" type="button" class="h-5 flex-1 cursor-pointer rounded-[5px] text-[11px] font-medium uppercase" :class="mode === m ? 'bg-raised text-ink shadow-sm' : 'text-ink-2 hover:text-ink'" @click="mode = m">{{ m }}</button>
      </div>
      <div v-if="mode === 'hex'" class="flex">
        <input v-model="hexText" type="text" spellcheck="false" class="h-7 w-full rounded-ui border border-line bg-sunken px-2 font-mono text-xs uppercase text-ink" aria-label="Hex colour" @change="commitHex" @keydown.enter="commitHex" />
      </div>
      <div v-else class="grid gap-1" :class="alpha ? 'grid-cols-4' : 'grid-cols-3'">
        <label v-for="f in fields" :key="f.k" class="flex flex-col items-center gap-0.5">
          <input :value="f.v" type="number" min="0" :max="f.max" class="h-7 w-full rounded-ui border border-line bg-sunken px-1 text-center text-xs text-ink" :aria-label="f.k" @change="onField(f, $event)" />
          <span class="text-[10px] font-medium text-ink-3">{{ f.k }}</span>
        </label>
      </div>
    </div>

    <template v-if="presets">
      <div v-if="recentColors.length" class="flex flex-col gap-1">
        <span class="text-[10px] font-medium uppercase tracking-wide text-ink-3">Recent</span>
        <div class="flex flex-wrap gap-1">
          <button v-for="c in recentColors" :key="c" type="button" class="h-5 w-5 cursor-pointer rounded border border-line-strong" :class="checker" v-tip="c" :aria-label="c" @click="pickSwatch(c)"><span class="block h-full w-full rounded-[3px]" :style="{ background: c }" /></button>
        </div>
      </div>
      <div v-for="row in PRESET_ROWS" :key="row.label" class="flex flex-col gap-1">
        <span class="text-[10px] font-medium uppercase tracking-wide text-ink-3">{{ row.label }}</span>
        <div class="flex flex-wrap gap-1">
          <button v-for="c in row.colors" :key="c" type="button" class="h-5 w-5 cursor-pointer rounded border border-line-strong" :style="{ background: c }" v-tip="c" :aria-label="c" @click="pickSwatch(c)" />
        </div>
      </div>
    </template>
  </div>
</template>
