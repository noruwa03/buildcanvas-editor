<script setup lang="ts">
import { computed } from 'vue';
import type { PlanShape, Style, Vec2 } from '../../core/types';
import { isGradient, linearEnds } from '../../core/paint';
import { bboxOf } from '../../core/geom';
import { shapePoints } from '../../core/plan';

/**
 * Draws plan shapes as SVG. Optional overrides recolour them for highlights and ghosts. When the component
 * has a custom look, the largest filled shape (the body) takes its colour or gradient and opacity.
 */
const props = defineProps<{ shapes: PlanShape[]; uid?: string; look?: Style; stroke?: string; fill?: string; sw?: number; dash?: string; noText?: boolean }>();

const pts = (p: Vec2[]) => p.map((q) => `${q[0]},${q[1]}`).join(' ');

/** The shape that stands for the component's body: the filled shape with the biggest footprint. */
const body = computed(() => {
  if (!props.look?.fill) return -1;
  let best = -1, area = -1;
  props.shapes.forEach((s, i) => {
    if ((s.t !== 'poly' || !s.closed || !s.fill) && (s.t !== 'circle' || !s.fill)) return;
    const b = bboxOf(shapePoints(s));
    const a = b ? (b.maxX - b.minX) * (b.maxY - b.minY) : 0;
    if (a > area) { area = a; best = i; }
  });
  return best;
});
const gid = computed(() => `bcg-${props.uid ?? 'x'}`);
const grad = computed(() => (props.look?.fill && isGradient(props.look.fill) ? props.look.fill : null));
const ends = computed(() => (grad.value?.type === 'linear' ? linearEnds(grad.value.angle) : null));

const fillOf = (s: PlanShape, i: number) => {
  const own = 'fill' in s ? s.fill : undefined;
  if (props.fill !== undefined) return own ? props.fill : 'none';
  if (i === body.value && props.look?.fill) return grad.value ? `url(#${gid.value})` : (props.look.fill as string);
  return own ?? 'none';
};
const strokeOf = (s: PlanShape) => props.stroke ?? ('stroke' in s ? s.stroke : undefined) ?? 'none';
const swOf = (s: PlanShape) => props.sw ?? ('sw' in s ? s.sw : undefined) ?? 1;
const dashOf = (s: PlanShape) => props.dash ?? ('dash' in s ? s.dash : undefined);
const opacity = computed(() => (props.look?.opacity !== undefined ? props.look.opacity : undefined));
</script>

<template>
  <g :opacity="opacity">
    <defs v-if="grad">
      <linearGradient v-if="grad.type === 'linear' && ends" :id="gid" :x1="ends.x1" :y1="ends.y1" :x2="ends.x2" :y2="ends.y2">
        <stop v-for="(st, k) in grad.stops" :key="k" :offset="st.at" :style="{ stopColor: st.color }" />
      </linearGradient>
      <radialGradient v-else :id="gid" cx="0.5" cy="0.5" r="0.5">
        <stop v-for="(st, k) in grad.stops" :key="k" :offset="st.at" :style="{ stopColor: st.color }" />
      </radialGradient>
    </defs>
    <template v-for="(s, i) in shapes" :key="i">
      <polygon v-if="s.t === 'poly' && s.closed" :points="pts(s.pts)" :style="{ fill: fillOf(s, i), stroke: strokeOf(s) }" :stroke-width="swOf(s)" :stroke-dasharray="dashOf(s)" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      <polyline v-else-if="s.t === 'poly'" :points="pts(s.pts)" :style="{ fill: 'none', stroke: strokeOf(s) }" :stroke-width="swOf(s)" :stroke-dasharray="dashOf(s)" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      <circle v-else-if="s.t === 'circle'" :cx="s.c[0]" :cy="s.c[1]" :r="s.r" :style="{ fill: fillOf(s, i), stroke: strokeOf(s) }" :stroke-width="swOf(s)" :stroke-dasharray="dashOf(s)" vector-effect="non-scaling-stroke" />
      <line v-else-if="s.t === 'line'" :x1="s.a[0]" :y1="s.a[1]" :x2="s.b[0]" :y2="s.b[1]" :style="{ stroke: strokeOf(s) }" :stroke-width="swOf(s)" :stroke-dasharray="dashOf(s)" stroke-linecap="round" vector-effect="non-scaling-stroke" />
      <text v-else-if="s.t === 'text' && !noText" :x="s.p[0]" :y="s.p[1]" :font-size="s.size" :text-anchor="s.anchor ?? 'middle'" dominant-baseline="central" :font-weight="s.bold ? 600 : undefined" :style="{ fill: s.fill ?? 'var(--bc-ink-3)' }">{{ s.text }}</text>
    </template>
  </g>
</template>
