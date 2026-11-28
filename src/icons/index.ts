import { lucide, type LucideName } from './lucide';

export type { LucideName };

const custom = new Map<string, string>();

/**
 * Register your own icons. Each value is the inner markup of a 24x24 SVG drawn Lucide style
 * (2px stroke, round caps and joins, no fill). Use them anywhere an icon name is accepted.
 */
export function registerIcons(icons: Record<string, string>) {
  for (const [name, markup] of Object.entries(icons)) custom.set(name, markup);
}

/**
 * Turn an icon spec into SVG inner markup. A spec is one of:
 *  - "lucide:<name>" or a bare Lucide name
 *  - a name added with registerIcons()
 *  - raw inner SVG markup (starts with "<")
 */
export function resolveIcon(spec: string | undefined): string {
  if (!spec) return lucide.box;
  if (spec.startsWith('<')) return spec;
  const name = spec.startsWith('lucide:') ? spec.slice(7) : spec;
  return custom.get(name) ?? (lucide as Record<string, string>)[name] ?? lucide.box;
}
