import { describe, expect, it } from 'vitest';
import { coerceLayout, panelMode, parseLayout, parseLayouts } from '../src/core/embed';

describe('embed options: which views people can use', () => {
  it('reads one view the way people say it', () => {
    expect(parseLayout('plan')).toBe('plan');
    expect(parseLayout('Plan only')).toBe('plan');
    expect(parseLayout('2D')).toBe('plan');
    expect(parseLayout('plan and 3d')).toBe('split');
    expect(parseLayout('Plan + 3D')).toBe('split');
    expect(parseLayout('split')).toBe('split');
    expect(parseLayout('3d')).toBe('3d');
    expect(parseLayout('3D only')).toBe('3d');
    expect(parseLayout('nonsense')).toBeUndefined();
    expect(parseLayout(undefined)).toBeUndefined();
  });

  it('reads the list of allowed views, in a fixed order', () => {
    expect(parseLayouts('3d')).toEqual(['3d']);
    expect(parseLayouts('plan')).toEqual(['plan']);
    expect(parseLayouts('3d, plan')).toEqual(['plan', '3d']);
    expect(parseLayouts('plan, split, 3d')).toEqual(['plan', 'split', '3d']);
    expect(parseLayouts('plan and 3d')).toEqual(['split']);
    expect(parseLayouts('plan and 3d, 3d only')).toEqual(['split', '3d']);
    expect(parseLayouts('2d | 3d')).toEqual(['plan', '3d']);
    expect(parseLayouts(['3d', 'plan'])).toEqual(['plan', '3d']);
  });

  it('allows everything when the list is missing or makes no sense', () => {
    for (const v of [undefined, '', 'banana', null, 5]) expect(parseLayouts(v)).toEqual(['plan', 'split', '3d']);
  });

  it('picks the closest allowed view when the one asked for is not allowed', () => {
    expect(coerceLayout('split', ['3d'])).toBe('3d');
    expect(coerceLayout('split', ['plan'])).toBe('plan');
    expect(coerceLayout('plan', ['3d'])).toBe('3d');
    expect(coerceLayout('3d', ['plan'])).toBe('plan');
    expect(coerceLayout('plan', ['split', '3d'])).toBe('split');
    expect(coerceLayout('3d', ['plan', 'split'])).toBe('split');
    expect(coerceLayout('3d', ['3d'])).toBe('3d');
  });
});

describe('embed options: panels', () => {
  it('open, closed and off, as words or booleans', () => {
    expect(panelMode(true)).toBe('open');
    expect(panelMode(false)).toBe('off');
    expect(panelMode('')).toBe('open');
    expect(panelMode('open')).toBe('open');
    expect(panelMode('closed')).toBe('closed');
    expect(panelMode(' Collapsed ')).toBe('closed');
    for (const v of ['off', 'false', '0', 'no', 'none', 'hidden', 'OFF']) expect(panelMode(v)).toBe('off');
  });
  it('falls back for anything it does not know', () => {
    expect(panelMode(undefined)).toBe('open');
    expect(panelMode('sideways')).toBe('open');
    expect(panelMode('sideways', 'closed')).toBe('closed');
  });
});
