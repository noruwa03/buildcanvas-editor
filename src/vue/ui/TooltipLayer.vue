<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { keyLabels, type Tooltips } from './tooltip';

/**
 * Draws the tooltip that `v-tip` asks for. One per editor, placed inside the editor's root so it picks up the theme,
 * works inside a shadow root and never leaves the embed. It sits below the control, flips above when there is no room, and
 * is kept inside the editor's edges.
 */
const props = defineProps<{ tips: Tooltips; root: HTMLElement | null }>();

const el = ref<HTMLElement | null>(null);
const pos = ref({ left: 0, top: 0, ready: false });
const GAP = 7;
const EDGE = 6;

function place() {
  const t = props.tips.state.tip;
  const tip = el.value;
  const root = props.root;
  if (!t || !tip || !root || !t.el.isConnected) return;
  const a = t.el.getBoundingClientRect();
  const r = root.getBoundingClientRect();
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const ax = a.left - r.left;
  const ay = a.top - r.top;
  const room = { top: ay, bottom: r.height - (ay + a.height), left: ax, right: r.width - (ax + a.width) };
  const want = t.spec.side ?? 'bottom';
  const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
  const fits = (s: keyof typeof room) => room[s] >= ((s === 'top' || s === 'bottom' ? h : w) + GAP + EDGE);
  const side = fits(want) ? want : fits(opposite[want]) ? opposite[want] : want;
  let left: number;
  let top: number;
  if (side === 'top' || side === 'bottom') {
    left = ax + a.width / 2 - w / 2;
    top = side === 'bottom' ? ay + a.height + GAP : ay - h - GAP;
  } else {
    top = ay + a.height / 2 - h / 2;
    left = side === 'right' ? ax + a.width + GAP : ax - w - GAP;
  }
  pos.value = {
    left: Math.round(Math.max(EDGE, Math.min(left, r.width - w - EDGE))),
    top: Math.round(Math.max(EDGE, Math.min(top, r.height - h - EDGE))),
    ready: true,
  };
}

watch(
  () => props.tips.state.tip,
  async (t, prev) => {
    if (!t) return;
    if (!prev || prev.el !== t.el) pos.value = { ...pos.value, ready: false };
    await nextTick();
    place();
  },
  { flush: 'post' },
);
</script>

<template>
  <div
    v-if="tips.state.tip"
    :id="tips.state.tip.id"
    ref="el"
    role="tooltip"
    class="animate-fade pointer-events-auto absolute z-[70] w-max max-w-[280px] rounded-md bg-ink px-2 py-1 text-xs leading-snug text-bg shadow-pop motion-reduce:animate-none"
    :style="{ left: pos.left + 'px', top: pos.top + 'px', visibility: pos.ready ? 'visible' : 'hidden' }"
    @pointerenter="tips.keep()"
    @pointerleave="tips.hide(false)"
  >
    <div class="flex items-center gap-2.5">
      <span class="font-medium">{{ tips.state.tip.spec.text }}</span>
      <span v-if="tips.state.tip.spec.keys" class="flex shrink-0 gap-0.5">
        <kbd v-for="(k, i) in keyLabels(tips.state.tip.spec.keys)" :key="i" class="inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-bg/20 px-1 font-sans text-[10px] font-medium text-bg">{{ k }}</kbd>
      </span>
    </div>
    <div v-if="tips.state.tip.spec.desc" class="mt-0.5 text-[11px] text-bg/70">{{ tips.state.tip.spec.desc }}</div>
  </div>
</template>
