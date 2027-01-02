/**
 * useAccent.ts — the custom accent color switch (issue #53 / C8), kept out of
 * the arithmetic modules (calculator.ts / expression.ts are the SSOT and stay
 * untouched). This composable owns the selected accent — one of 6 preset M3
 * seeds — persisted to localStorage under 'calc-accent-v1' (independent of
 * 'calc-theme-v1') and reflected onto document.documentElement.dataset.accent.
 *
 * The CSS layers that consume it (in App.vue) map [data-accent] ×
 * [data-theme] to the 4 primary-family tokens with hardcoded hex values
 * (pipeline/accent-color.md §3) — a pure CSS-variable flip, exactly like the
 * theme switch. No runtime color derivation: material-color-utilities stays
 * out of the bundle (design-review P1 decision).
 *
 * The chip strip's open/closed state also lives here (like useMemory's fold
 * state): it starts COLLAPSED on every load (the collapsed layout is
 * byte-identical to the pre-#53 shell) and is intentionally NOT persisted —
 * only the accent selection survives a reload.
 *
 * localStorage access is fully guarded (a `typeof window` check plus a
 * try/catch everywhere) so it never throws in a node/jsdom environment that
 * lacks a real storage — mirroring useTheme.ts / useMemory.ts. The selection
 * is LOADED at setup time (not onMounted) so the first render already
 * reflects the restored accent and `data-accent` is on <html> before the
 * first paint (no flash).
 */
import { ref, computed, type Ref, type ComputedRef } from 'vue';

export type AccentId =
  | 'purple'
  | 'blue'
  | 'green'
  | 'rose'
  | 'orange'
  | 'gray';

// Namespaced persistence key, independent of the theme key (spec AC8).
export const ACCENT_KEY = 'calc-accent-v1';

// Default accent = the frozen M3 purple baseline (spec: 預設＝紫).
export const DEFAULT_ACCENT: AccentId = 'purple';

/** One preset chip: id + the seed color it displays + its zh-TW label. */
export interface AccentPreset {
  id: AccentId;
  /** Seed color shown on the chip (solid circle). */
  seed: string;
  /** zh-TW label (aria-label / title). */
  label: string;
}

/**
 * The 6 preset accents (v1 — the custom color picker is deferred to v1.1).
 * Seeds follow the design review's must-fixes: the 4th chip is true rose
 * #b82d6c (not the near-purple #6b3fa0) and gray is mid-gray #757575 (not
 * #3a3a3a, which was invisible on dark surfaces). Order = chip order.
 */
export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { id: 'purple', seed: '#6750a4', label: '紫' },
  { id: 'blue', seed: '#1369d1', label: '藍' },
  { id: 'green', seed: '#0f6e5b', label: '綠' },
  { id: 'rose', seed: '#b82d6c', label: '玫瑰紅' },
  { id: 'orange', seed: '#8f4b00', label: '橘' },
  { id: 'gray', seed: '#757575', label: '灰' },
];

const ACCENT_IDS: readonly string[] = ACCENT_PRESETS.map((p) => p.id);

/** Type guard: a stored/corrupt value is only honored if it is a real preset. */
function isAccentId(value: string): value is AccentId {
  return ACCENT_IDS.includes(value);
}

// --- guarded storage (mirror useTheme.ts exactly) --------------------------

/** Read a key without ever throwing; null when absent or storage unavailable. */
function readStore(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Write a key; a no-op (never throwing) when storage is unavailable. */
function writeStore(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable or over quota — ignore */
  }
}

/**
 * Reflect the accent onto document.documentElement.dataset.accent so the
 * App.vue [data-accent] token table repaints the primary family. Guarded so
 * jsdom / SSR never throw.
 */
function applyAccent(id: AccentId): void {
  try {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-accent', id);
  } catch {
    /* ignore */
  }
}

export interface Accent {
  /** Current accent; 'purple' (the frozen baseline) when nothing is stored. */
  accent: Ref<AccentId>;
  /** Choose an accent: persists to 'calc-accent-v1' + applies data-accent. */
  setAccent(id: AccentId): void;
  /** Chip strip open/closed. Starts false (collapsed) and is NOT persisted. */
  isExpanded: Ref<boolean>;
  /** Toggle the chip strip open/closed. */
  toggleExpanded(): void;
  /** aria-label for the palette toggle, naming the NEXT action (zh-TW). */
  toggleAriaLabel: ComputedRef<string>;
}

export function useAccent(): Accent {
  // Load the persisted accent up-front; an absent or corrupt value => the
  // default purple. data-accent is ALWAYS set (even for the default), so the
  // App.vue token table has a deterministic starting point.
  const raw = readStore(ACCENT_KEY);
  const initial: AccentId =
    raw !== null && isAccentId(raw) ? raw : DEFAULT_ACCENT;
  const accent = ref<AccentId>(initial);

  // Apply immediately (setup, not onMounted) so <html data-accent> is correct
  // before the first paint — no flash of the wrong accent after reload.
  applyAccent(initial);

  // The chip strip starts collapsed on every load (spec: 收合＝預設, the
  // collapsed layout is byte-identical to the current shell); the open state
  // is deliberately not persisted.
  const isExpanded = ref(false);

  // The aria-label reads as the ACTION the next click performs (zh-TW), the
  // same convention as the theme / sci-mode toggles: collapsed -> 展開強調色,
  // expanded -> 收合強調色.
  const toggleAriaLabel = computed(() =>
    isExpanded.value ? '收合強調色' : '展開強調色',
  );

  function setAccent(id: AccentId): void {
    accent.value = id;
    writeStore(ACCENT_KEY, id);
    applyAccent(id);
  }

  function toggleExpanded(): void {
    isExpanded.value = !isExpanded.value;
  }

  return { accent, setAccent, isExpanded, toggleExpanded, toggleAriaLabel };
}