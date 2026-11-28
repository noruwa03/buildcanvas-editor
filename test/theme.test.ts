import { describe, expect, it } from 'vitest';
import { luminance, parseColor, readableOn } from '../src/core/color';
import { COLOR_KEYS, DEFAULT_COLORS, FONTS, PRESETS, isDefaultTheme, matchPreset, sanitizeTheme, themeVars, withPreset } from '../src/core/theme';

const contrast = (a: string, b: string) => {
  const la = luminance(parseColor(a)!);
  const lb = luminance(parseColor(b)!);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

describe('sanitizeTheme', () => {
  it('keeps real colours, as hex without alpha, and drops everything else', () => {
    const t = sanitizeTheme({
      light: { accent: 'rebeccapurple-ish', surface: 'rgb(250, 240, 230)', canvas: '#fff8', bogus: '#000000', sky: 12 },
      dark: { accent: 'hsl(210 80% 60%)' },
      radius: 40,
      font: 'comic-sans',
      other: 1,
    });
    expect(t.light).toEqual({ surface: '#faf0e6', canvas: '#ffffff' });
    expect(Object.keys(t.dark!)).toEqual(['accent']);
    expect(t.dark!.accent).toMatch(/^#[0-9a-f]{6}$/);
    expect(t.radius).toBe(16);
    expect(t.font).toBeUndefined();
    expect(Object.keys(t).sort()).toEqual(['dark', 'light', 'radius']);
  });

  it('gives the answer that docs/guides/theming.md shows', () => {
    expect(sanitizeTheme({ light: { accent: 'teal' }, radius: 99, font: 'comic' })).toEqual({ light: { accent: '#008080' }, radius: 16 });
  });

  it('never throws on rubbish', () => {
    for (const bad of [null, undefined, 3, 'x', [], { light: null, dark: 5, radius: 'big', font: {} }, { light: [] }]) expect(() => sanitizeTheme(bad)).not.toThrow();
    expect(sanitizeTheme(null)).toEqual({});
    expect(sanitizeTheme({ radius: NaN })).toEqual({});
  });

  it('rounds the radius to half a pixel', () => {
    expect(sanitizeTheme({ radius: 7.26 }).radius).toBe(7.5);
    expect(sanitizeTheme({ radius: -3 }).radius).toBe(0);
  });

  it('accepts every font the editor offers', () => {
    for (const f of Object.keys(FONTS)) expect(sanitizeTheme({ font: f }).font).toBe(f);
  });
});

describe('themeVars', () => {
  it('changes nothing for an empty theme, or for the defaults', () => {
    expect(themeVars({}, false)).toEqual({});
    expect(themeVars({}, true)).toEqual({});
    expect(themeVars({ radius: 6, font: 'satoshi' }, false)).toEqual({});
    expect(isDefaultTheme({ radius: 6, font: 'satoshi' })).toBe(true);
  });

  it('sets the accent with a soft tint and a readable label colour', () => {
    const v = themeVars({ light: { accent: '#7c3aed' } }, false);
    expect(v['--bc-accent']).toBe('#7c3aed');
    expect(v['--bc-accent-soft']).toBe('rgb(124 58 237 / 0.12)');
    expect(v['--bc-on-accent']).toBe('#ffffff');
    expect(themeVars({ dark: { accent: '#7c3aed' } }, true)['--bc-accent-soft']).toBe('rgb(124 58 237 / 0.18)');
    // a light accent takes dark text
    expect(themeVars({ light: { accent: '#fde047' } }, false)['--bc-on-accent']).toBe('#111111');
  });

  it('keeps light and dark apart: only the theme in use is applied', () => {
    const t = { light: { accent: '#ff0000' }, dark: { accent: '#00ff00' } };
    expect(themeVars(t, false)['--bc-accent']).toBe('#ff0000');
    expect(themeVars(t, true)['--bc-accent']).toBe('#00ff00');
    expect(themeVars({ dark: { accent: '#00ff00' } }, false)).toEqual({});
  });

  it('keeps text readable whatever the panel colour is', () => {
    const dark = themeVars({ light: { surface: '#10151c' } }, false);
    expect(dark['--bc-ink']).toBe('rgb(255 255 255 / 0.9)');
    expect(dark['color-scheme']).toBe('dark');
    expect(luminance(parseColor(dark['--bc-sunken']!)!)).toBeLessThan(luminance(parseColor(dark['--bc-surface']!)!));
    const light = themeVars({ dark: { surface: '#f4efe6' } }, true);
    expect(light['--bc-ink']).toBe('#37352f');
    expect(light['color-scheme']).toBe('light');
    expect(luminance(parseColor(light['--bc-raised']!)!)).toBeGreaterThan(luminance(parseColor(light['--bc-surface']!)!));
  });

  it('flips the plan ink when the paper is the opposite of the theme', () => {
    const v = themeVars({ light: { canvas: '#14181f' } }, false);
    expect(v['--bc-p-ink']).toBe('#cfd4dc');
    expect(v['--bc-dot']).toBe('rgb(255 255 255 / 0.2)');
    expect(themeVars({ light: { canvas: '#fffdf5' } }, false)['--bc-p-ink']).toBeUndefined();
    expect(themeVars({ dark: { canvas: '#f5f5f5' } }, true)['--bc-p-ink']).toBe('#2f3640');
  });

  it('derives the bottom of the 3D background from the top', () => {
    const v = themeVars({ light: { sky: '#f0f4ff' } }, false);
    expect(v['--bc-3d-top']).toBe('#f0f4ff');
    expect(luminance(parseColor(v['--bc-3d-bottom']!)!)).toBeLessThan(luminance(parseColor('#f0f4ff')!));
    const d = themeVars({ dark: { sky: '#202938' } }, true);
    expect(luminance(parseColor(d['--bc-3d-bottom']!)!)).toBeLessThan(luminance(parseColor('#202938')!) * 0.8);
  });

  it('sets the radius and the font, once changed', () => {
    expect(themeVars({ radius: 10 }, false)['--bc-radius']).toBe('10px');
    expect(themeVars({ radius: 0 }, true)['--bc-radius']).toBe('0px');
    expect(themeVars({ font: 'mono' }, false)['--bc-font']).toBe(FONTS.mono!.stack);
  });

  it('only ever returns custom properties and color-scheme', () => {
    const all = Object.fromEntries(COLOR_KEYS.map((k) => [k, '#336699']));
    for (const dark of [false, true]) for (const k of Object.keys(themeVars({ light: all, dark: all, radius: 3, font: 'serif' }, dark))) expect(k === 'color-scheme' || k.startsWith('--bc-')).toBe(true);
  });
});

describe('presets', () => {
  it('have unique ids and a complete light and dark theme (the default is empty)', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      if (p.id === 'default') {
        expect(p.tokens).toEqual({});
        continue;
      }
      for (const mode of ['light', 'dark'] as const) {
        expect(Object.keys(p.tokens[mode] ?? {}).sort(), `${p.id} ${mode}`).toEqual([...COLOR_KEYS].sort());
        expect(sanitizeTheme(p.tokens)[mode], `${p.id} ${mode}`).toEqual(p.tokens[mode]);
      }
    }
  });

  it('keep text and buttons legible', () => {
    for (const p of PRESETS) {
      for (const mode of ['light', 'dark'] as const) {
        const c = { ...DEFAULT_COLORS[mode], ...(p.tokens[mode] ?? {}) };
        const v = themeVars({ [mode]: c }, mode === 'dark');
        // text on the panels, label colour on the accent
        const ink = mode === 'dark' ? '#ffffff' : '#37352f';
        expect(contrast(ink, c.surface), `${p.id} ${mode} text`).toBeGreaterThan(7);
        expect(contrast(readableOn(parseColor(c.accent)!), c.accent), `${p.id} ${mode} accent`).toBeGreaterThan(3.5);
        // the theme in use is still the kind the stylesheet expects, so the plan palette is not flipped
        expect(v['--bc-p-ink'], `${p.id} ${mode} plan`).toBeUndefined();
      }
    }
  });

  it('are recognised again after applying them, and keep radius and font', () => {
    for (const p of PRESETS) expect(matchPreset(withPreset({}, p.id))).toBe(p.id);
    const t = withPreset({ radius: 12, font: 'serif', light: { accent: '#000000' } }, 'ocean');
    expect(t.radius).toBe(12);
    expect(t.font).toBe('serif');
    expect(t.light!.accent).toBe('#0891b2');
    expect(matchPreset({ light: { accent: '#123456' } })).toBeNull();
  });
});
