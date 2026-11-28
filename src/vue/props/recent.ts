import { ref } from 'vue';

const KEY = 'buildcanvas:recent-colors';
const load = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 14) : [];
  } catch {
    return [];
  }
};

/** Colours the person used lately, newest first. Kept in localStorage when the browser allows it. */
export const recentColors = ref<string[]>(load());

export function rememberColor(hex: string) {
  const h = hex.toLowerCase();
  recentColors.value = [h, ...recentColors.value.filter((c) => c !== h)].slice(0, 14);
  try {
    localStorage.setItem(KEY, JSON.stringify(recentColors.value));
  } catch {
    /* storage can be blocked in sandboxed frames; the in-memory list still works */
  }
}

/** Starting swatches: neutrals, accents, soft tints, and common building and equipment materials. */
export const PRESET_ROWS: { label: string; colors: string[] }[] = [
  { label: 'Neutrals', colors: ['#ffffff', '#f1f1ef', '#d9d9d6', '#9b9a97', '#5a5955', '#37352f', '#1d1d1f', '#000000'] },
  { label: 'Colours', colors: ['#e03e3e', '#d9730d', '#dfab01', '#0f9d6e', '#0b6e99', '#2383e2', '#6940a5', '#ad1a72'] },
  { label: 'Tints', colors: ['#fbe4e4', '#faebdd', '#fbf3db', '#ddedea', '#ddebf1', '#d3e5ef', '#eae4f2', '#f4dfeb'] },
  { label: 'Materials', colors: ['#a8a8a4', '#8a96a3', '#a8553b', '#b88a5c', '#9ec9e8', '#b87333', '#c9a24e', '#3b3f45'] },
];
