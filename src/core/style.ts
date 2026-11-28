import type { PartStyle, Style } from './types';
import { normalizePaint } from './paint';

const unit = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, +v.toFixed(4))) : undefined);

function cleanPart(raw: unknown): PartStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: PartStyle = {};
  const fill = normalizePaint(r.fill);
  if (fill !== undefined) out.fill = fill;
  const o = unit(r.opacity), ro = unit(r.roughness), me = unit(r.metalness);
  if (o !== undefined) out.opacity = o;
  if (ro !== undefined) out.roughness = ro;
  if (me !== undefined) out.metalness = me;
  return Object.keys(out).length ? out : undefined;
}

/** Clean untrusted style data. Anything unusable is dropped. Returns undefined when nothing is left. */
export function normalizeStyle(raw: unknown): Style | undefined {
  const base = cleanPart(raw);
  const out: Style = { ...(base ?? {}) };
  const parts = raw && typeof raw === 'object' ? (raw as Style).parts : undefined;
  if (parts && typeof parts === 'object' && !Array.isArray(parts)) {
    const cleaned: Record<string, PartStyle> = {};
    for (const [name, p] of Object.entries(parts)) {
      const c = cleanPart(p);
      if (c) cleaned[name] = c;
    }
    if (Object.keys(cleaned).length) out.parts = cleaned;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Apply a patch to a style. A key set to undefined is removed. Returns undefined when nothing is left. */
export function patchStyle(style: Style | undefined, patch: Partial<PartStyle>): Style | undefined {
  const next: Style = { ...(style ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete (next as Record<string, unknown>)[k];
    else (next as Record<string, unknown>)[k] = v;
  }
  return Object.keys(next).length ? next : undefined;
}

export function patchPartStyle(style: Style | undefined, part: string, patch: Partial<PartStyle>): Style | undefined {
  const next: Style = { ...(style ?? {}) };
  const parts = { ...(next.parts ?? {}) };
  const cur: PartStyle = { ...(parts[part] ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete (cur as Record<string, unknown>)[k];
    else (cur as Record<string, unknown>)[k] = v;
  }
  if (Object.keys(cur).length) parts[part] = cur;
  else delete parts[part];
  if (Object.keys(parts).length) next.parts = parts;
  else delete next.parts;
  return Object.keys(next).length ? next : undefined;
}

/** The look of one part: the component-wide look, overridden by the part's own. */
export function lookOf(style: Style | undefined, part: string): PartStyle {
  if (!style) return {};
  const { parts, ...whole } = style;
  return { ...whole, ...(parts?.[part] ?? {}) };
}

export const hasStyle = (s: Style | undefined) => !!s && Object.keys(s).length > 0;
