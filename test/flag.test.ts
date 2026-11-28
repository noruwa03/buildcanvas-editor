import { describe, expect, it } from 'vitest';
import { flag } from '../src/core/flag';

describe('flag: options that arrive as HTML attributes', () => {
  it('passes real booleans through', () => {
    expect(flag(true, false)).toBe(true);
    expect(flag(false, true)).toBe(false);
  });
  it('falls back when the option is not set', () => {
    expect(flag(undefined, true)).toBe(true);
    expect(flag(undefined, false)).toBe(false);
  });
  it('treats "false", "0", "off" and "no" as off, whatever the case or spacing', () => {
    for (const v of ['false', 'FALSE', ' False ', '0', 'off', 'No']) expect(flag(v, true)).toBe(false);
  });
  it('treats an empty or any other attribute as on', () => {
    for (const v of ['', 'true', '1', 'on', 'downloads']) expect(flag(v, false)).toBe(true);
  });
});
