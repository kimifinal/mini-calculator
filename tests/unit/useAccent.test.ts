import { describe, it, expect, beforeEach } from 'vitest';
import {
  useAccent,
  ACCENT_KEY,
  ACCENT_PRESETS,
  DEFAULT_ACCENT,
} from '../../src/composables/useAccent';

// The unit suite is the behavioural contract for the accent switch in
// src/composables/useAccent.ts (issue #53 / C8). The selection persists to
// localStorage 'calc-accent-v1' and loads at setup time, so we clean both the
// store key and the <html> data-accent attribute before every test for
// isolation (a previous test may have left an attribute behind).

beforeEach(() => {
  window.localStorage.removeItem(ACCENT_KEY);
  document.documentElement.removeAttribute('data-accent');
});

describe('useAccent() — accent selection', () => {
  it('starts at the default purple with an empty store and applies it', () => {
    const accent = useAccent();
    expect(accent.accent.value).toBe(DEFAULT_ACCENT);
    expect(DEFAULT_ACCENT).toBe('purple');
    // Applied at setup (not onMounted) so the first paint is correct.
    expect(document.documentElement.dataset.accent).toBe('purple');
  });

  it('restores a persisted accent at setup and applies it (no flicker)', () => {
    window.localStorage.setItem(ACCENT_KEY, 'blue');
    const accent = useAccent();
    expect(accent.accent.value).toBe('blue');
    expect(document.documentElement.dataset.accent).toBe('blue');
  });

  it('ignores a corrupt value and falls back to the default', () => {
    window.localStorage.setItem(ACCENT_KEY, 'chartreuse');
    const accent = useAccent();
    expect(accent.accent.value).toBe(DEFAULT_ACCENT);
    expect(document.documentElement.dataset.accent).toBe('purple');
  });

  it('setAccent persists the choice and reflects data-accent', () => {
    const accent = useAccent();
    accent.setAccent('rose');
    expect(accent.accent.value).toBe('rose');
    expect(window.localStorage.getItem(ACCENT_KEY)).toBe('rose');
    expect(document.documentElement.dataset.accent).toBe('rose');
    // A fresh instance reads the persisted choice back.
    expect(useAccent().accent.value).toBe('rose');
  });

  it('is independent of the theme key (calc-theme-v1 untouched)', () => {
    window.localStorage.setItem('calc-theme-v1', 'dark');
    const accent = useAccent();
    accent.setAccent('green');
    expect(window.localStorage.getItem(ACCENT_KEY)).toBe('green');
    expect(window.localStorage.getItem('calc-theme-v1')).toBe('dark');
  });
});

describe('useAccent() — chip strip open/closed state', () => {
  it('starts collapsed (the default, spec AC2)', () => {
    const accent = useAccent();
    expect(accent.isExpanded.value).toBe(false);
  });

  it('toggleExpanded flips the state and the aria-label (zh-TW)', () => {
    const accent = useAccent();
    // Collapsed -> the NEXT action is to expand.
    expect(accent.toggleAriaLabel.value).toBe('展開強調色');
    accent.toggleExpanded();
    expect(accent.isExpanded.value).toBe(true);
    // Expanded -> the NEXT action is to collapse.
    expect(accent.toggleAriaLabel.value).toBe('收合強調色');
    accent.toggleExpanded();
    expect(accent.isExpanded.value).toBe(false);
    expect(accent.toggleAriaLabel.value).toBe('展開強調色');
  });

  it('the open/closed state is NOT persisted across instances', () => {
    const a = useAccent();
    a.toggleExpanded();
    expect(a.isExpanded.value).toBe(true);
    // Only the accent SELECTION survives a reload — a fresh instance starts
    // collapsed again (spec AC2: 收合＝預設).
    expect(useAccent().isExpanded.value).toBe(false);
  });
});

describe('ACCENT_PRESETS — the 6 preset chips (spec AC3 / must-fix #1,#2,#3)', () => {
  it('has exactly 6 presets (no 7th custom chip in v1 — P1 deferred)', () => {
    expect(ACCENT_PRESETS).toHaveLength(6);
  });

  it('carries the review-mandated seeds: rose #b82d6c, gray #757575', () => {
    const byId = Object.fromEntries(
      ACCENT_PRESETS.map((p) => [p.id, p] as const),
    );
    // must-fix #2: the 4th chip is true rose, NOT the near-purple #6b3fa0.
    expect(byId.rose.seed).toBe('#b82d6c');
    // must-fix #3: gray is mid-gray #757575 (visible on dark), NOT #3a3a3a.
    expect(byId.gray.seed).toBe('#757575');
    // The frozen baseline purple seed.
    expect(byId.purple.seed).toBe('#6750a4');
  });

  it('gives every chip a zh-TW label and a unique id', () => {
    const ids = ACCENT_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of ACCENT_PRESETS) {
      expect(p.label.length, `label for ${p.id}`).toBeGreaterThan(0);
    }
    expect(ACCENT_PRESETS.map((p) => p.label)).toEqual([
      '紫',
      '藍',
      '綠',
      '玫瑰紅',
      '橘',
      '灰',
    ]);
  });
});