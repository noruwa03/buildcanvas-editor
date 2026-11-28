import { shallowReactive, type Directive } from 'vue';

/** What a tooltip says. A plain string is the label alone. */
export interface TipSpec {
  /** The label, short enough for one line. */
  text: string;
  /** A second line in a lighter tone, for what the control does when the label alone is not enough. */
  desc?: string;
  /** The shortcut, written as keys joined with "+": "Mod+Shift+Z". Mod shows as Cmd on a Mac and Ctrl elsewhere. */
  keys?: string;
  /** Preferred side. The tooltip flips to the other side when there is no room. Default: below. */
  side?: 'top' | 'bottom' | 'left' | 'right';
}
export type TipValue = string | TipSpec | null | undefined | false;

export interface ActiveTip {
  el: HTMLElement;
  spec: TipSpec;
  id: string;
}

export interface Tooltips {
  /** The tooltip on show, or null. Read by the layer that draws it. */
  state: { tip: ActiveTip | null };
  /** Tie this controller to the editor's root element, so controls inside it can find it. */
  attach(root: HTMLElement): void;
  detach(): void;
  show(el: HTMLElement, spec: TipSpec, how: 'hover' | 'focus'): void;
  /** Hide after a short grace period, or at once. `el` limits it to the tooltip of that element. */
  hide(now?: boolean, el?: HTMLElement): void;
  /** The pointer moved from the control onto the tooltip itself: keep it open. */
  keep(): void;
}

/** Wait this long before the first tooltip of a visit appears. Moving to a neighbouring control shows its tooltip at once. */
const HOVER_DELAY = 450;
const WARM_MS = 500;
const GRACE_MS = 90;

const registry = new WeakMap<Element, Tooltips>();
let seq = 0;

export function createTooltips(): Tooltips {
  const state = shallowReactive<{ tip: ActiveTip | null }>({ tip: null });
  let root: HTMLElement | null = null;
  let timer = 0;
  let graceTimer = 0;
  let lastHide = 0;
  const off: Array<() => void> = [];

  function describe(el: HTMLElement, id: string | null) {
    if (id) el.setAttribute('aria-describedby', id);
    else el.removeAttribute('aria-describedby');
  }
  function close() {
    window.clearTimeout(graceTimer);
    const t = state.tip;
    if (!t) return;
    describe(t.el, null);
    state.tip = null;
    lastHide = Date.now();
  }

  return {
    state,
    attach(r) {
      root = r;
      registry.set(r, this);
      const onKey = (e: KeyboardEvent) => e.key === 'Escape' && state.tip && close();
      const onAway = () => {
        window.clearTimeout(timer);
        close();
      };
      r.addEventListener('keydown', onKey, true);
      r.addEventListener('scroll', onAway, true);
      r.addEventListener('wheel', onAway, { capture: true, passive: true });
      off.push(() => r.removeEventListener('keydown', onKey, true), () => r.removeEventListener('scroll', onAway, true), () => r.removeEventListener('wheel', onAway, true));
    },
    detach() {
      window.clearTimeout(timer);
      close();
      for (const f of off.splice(0)) f();
      if (root) registry.delete(root);
      root = null;
    },
    show(el, spec, how) {
      window.clearTimeout(timer);
      window.clearTimeout(graceTimer);
      const open = () => {
        const prev = state.tip;
        if (prev && prev.el !== el) describe(prev.el, null);
        const id = prev && prev.el === el ? prev.id : `bc-tip-${++seq}`;
        state.tip = { el, spec, id };
        describe(el, id);
      };
      // Another tooltip is showing, or one just closed: this is the same visit, so do not make people wait again.
      const warm = !!state.tip || Date.now() - lastHide < WARM_MS;
      if (how === 'focus' || warm) open();
      else timer = window.setTimeout(open, HOVER_DELAY);
    },
    hide(now = false, el) {
      window.clearTimeout(timer);
      const t = state.tip;
      if (!t || (el && t.el !== el)) return;
      if (now) close();
      else {
        window.clearTimeout(graceTimer);
        graceTimer = window.setTimeout(close, GRACE_MS);
      }
    },
    keep() {
      window.clearTimeout(graceTimer);
    },
  };
}

function normalize(v: TipValue): TipSpec | null {
  if (!v) return null;
  if (typeof v === 'string') return v.trim() ? { text: v } : null;
  return v.text ? v : null;
}

/** A control has no name a screen reader can use when it has no text and no label: a button holding only an icon. */
function needsName(el: HTMLElement) {
  return el.matches('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="switch"]') && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && !(el.textContent ?? '').trim();
}

const NAMED = 'data-bc-tip-name';
function syncName(el: HTMLElement, spec: TipSpec | null) {
  if (spec && needsName(el)) {
    el.setAttribute('aria-label', spec.text);
    el.setAttribute(NAMED, '');
  } else if (el.hasAttribute(NAMED)) {
    if (spec) el.setAttribute('aria-label', spec.text);
    else {
      el.removeAttribute('aria-label');
      el.removeAttribute(NAMED);
    }
  }
}

interface Bound {
  spec: TipSpec | null;
  off: () => void;
}
const bound = new WeakMap<HTMLElement, Bound>();
const controllerOf = (el: HTMLElement) => {
  const root = el.closest('.bc-root');
  return root ? registry.get(root) : undefined;
};

/**
 * v-tip: a tooltip for a control.
 *
 *   <button v-tip="'Undo'">            a label
 *   <button v-tip="{ text: 'Undo', keys: 'Mod+Z' }">   a label with its shortcut
 *
 * It waits a moment on hover, shows at once on keyboard focus, closes on click, scroll or Escape, and never shows on touch.
 * An icon-only control that has no accessible name takes the tooltip's text as its `aria-label`.
 */
export const vTip: Directive<HTMLElement, TipValue> = {
  mounted(el, binding) {
    const b: Bound = { spec: normalize(binding.value), off: () => {} };
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !b.spec) return;
      controllerOf(el)?.show(el, b.spec, 'hover');
    };
    const leave = () => controllerOf(el)?.hide(false, el);
    const focus = () => {
      if (b.spec && el.matches(':focus-visible')) controllerOf(el)?.show(el, b.spec, 'focus');
    };
    const away = () => controllerOf(el)?.hide(true, el);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focus', focus);
    el.addEventListener('blur', away);
    el.addEventListener('pointerdown', away);
    b.off = () => {
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('focus', focus);
      el.removeEventListener('blur', away);
      el.removeEventListener('pointerdown', away);
    };
    bound.set(el, b);
    syncName(el, b.spec);
  },
  updated(el, binding) {
    const b = bound.get(el);
    if (!b) return;
    b.spec = normalize(binding.value);
    syncName(el, b.spec);
    const ctl = controllerOf(el);
    const live = ctl?.state.tip;
    if (ctl && live && live.el === el) {
      if (b.spec) ctl.state.tip = { ...live, spec: b.spec };
      else ctl.hide(true, el);
    }
  },
  beforeUnmount(el) {
    controllerOf(el)?.hide(true, el);
    const b = bound.get(el);
    b?.off();
    bound.delete(el);
  },
  getSSRProps: () => ({}),
};

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
const KEY_NAMES: Record<string, string> = mac ? { Mod: '⌘', Shift: '⇧', Alt: '⌥', Del: '⌫', Enter: '↩' } : { Mod: 'Ctrl' };
/** "Mod+Shift+Z" as the keys to draw: Cmd, Shift and Z on a Mac, Ctrl, Shift and Z elsewhere. */
export function keyLabels(keys: string): string[] {
  return keys.split('+').map((k) => KEY_NAMES[k] ?? k);
}
