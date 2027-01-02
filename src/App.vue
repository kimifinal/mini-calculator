<script setup lang="ts">
import Calculator from './components/Calculator.vue';
</script>

<template>
  <Calculator />
</template>

<style>
/* Material Design 3 — dark baseline tokens (frozen SSOT; see DESIGN.md).
   Sourced from m3.material.io baseline dark scheme. */
:root {
  color-scheme: dark;
  --md-primary: #d0bcff;
  --md-on-primary: #381e72;
  --md-primary-container: #4f378b;
  --md-on-primary-container: #eaddff;
  --md-secondary: #ccc2dc;
  --md-on-secondary: #332d41;
  --md-secondary-container: #4a4458;
  --md-on-secondary-container: #e8def8;
  --md-tertiary: #efb8c8;
  --md-on-tertiary: #492532;
  --md-error: #f2b8b5;
  --md-on-error: #601410;
  --md-error-container: #8c1d18;
  --md-on-error-container: #f9dedc;
  --md-surface: #141218;
  --md-on-surface: #e6e0e9;
  --md-surface-variant: #49454f;
  --md-on-surface-variant: #cac4d0;
  --md-outline: #938f99;
  --md-outline-variant: #49454f;
  --md-sc-lowest: #0f0d13;
  --md-sc-low: #1d1b20;
  --md-sc: #211f26;
  --md-sc-high: #2b2930;
  --md-sc-highest: #36343b;
  --md-sc-bright: #3b383e;
  --md-font: 'Roboto', 'Google Sans', system-ui, -apple-system, sans-serif;
}

/*
 * Light theme (M3 baseline light scheme). Two layers, in this priority order:
 *
 * 1. FOLLOW THE OS — when the OS prefers light, override :root with the light
 *    values. A media query does not change specificity, so this :root (0,0,1)
 *    still ties the dark default; source order wins, so it applies after the
 *    dark block. When the OS prefers dark (or is unset), this media block never
 *    matches and the dark :root above stays in effect.
 *
 * 2. FORCED OVERRIDE (the JS toggle) — `[data-theme="light"]` /
 *    `[data-theme="dark"]` attribute selectors on <html> have specificity
 *    0,1,0, which OUT-SPECIFIES both the bare :root and the @media :root
 *    (both 0,0,1), so a stored or user-chosen theme always beats the OS
 *    preference. 'system' is represented by the ABSENCE of the attribute, so
 *    control falls through to the layers above. Each forced layer carries the
 *    FULL token set so a forced choice is complete regardless of OS.
 *
 * --md-* names follow the legacy MD3 naming (see DESIGN.md); the light values
 * map each token to its M3 baseline *light* role.
 */
@media (prefers-color-scheme: light) {
  :root {
    color-scheme: light;
    --md-primary: #6750a4;
    --md-on-primary: #ffffff;
    --md-primary-container: #eaddff;
    --md-on-primary-container: #21005d;
    --md-secondary: #625b71;
    --md-on-secondary: #ffffff;
    --md-secondary-container: #e8def8;
    --md-on-secondary-container: #1d192b;
    --md-tertiary: #7d5260;
    --md-on-tertiary: #ffffff;
    --md-error: #b3261e;
    --md-on-error: #ffffff;
    --md-error-container: #f9dedc;
    --md-on-error-container: #410e0b;
    --md-surface: #fef7ff;
    --md-on-surface: #1d1b20;
    --md-surface-variant: #e7e0ec;
    --md-on-surface-variant: #49454f;
    --md-outline: #79747e;
    --md-outline-variant: #cac4d0;
    --md-sc-lowest: #ffffff;
    --md-sc-low: #f7f2fa;
    --md-sc: #f3edf7;
    --md-sc-high: #ece6f0;
    --md-sc-highest: #e6e0e9;
    --md-sc-bright: #fef7ff;
  }
}

/* Forced: light scheme wins over the OS even when the OS prefers dark. */
[data-theme="light"] {
  color-scheme: light;
  --md-primary: #6750a4;
  --md-on-primary: #ffffff;
  --md-primary-container: #eaddff;
  --md-on-primary-container: #21005d;
  --md-secondary: #625b71;
  --md-on-secondary: #ffffff;
  --md-secondary-container: #e8def8;
  --md-on-secondary-container: #1d192b;
  --md-tertiary: #7d5260;
  --md-on-tertiary: #ffffff;
  --md-error: #b3261e;
  --md-on-error: #ffffff;
  --md-error-container: #f9dedc;
  --md-on-error-container: #410e0b;
  --md-surface: #fef7ff;
  --md-on-surface: #1d1b20;
  --md-surface-variant: #e7e0ec;
  --md-on-surface-variant: #49454f;
  --md-outline: #79747e;
  --md-outline-variant: #cac4d0;
  --md-sc-lowest: #ffffff;
  --md-sc-low: #f7f2fa;
  --md-sc: #f3edf7;
  --md-sc-high: #ece6f0;
  --md-sc-highest: #e6e0e9;
  --md-sc-bright: #fef7ff;
}

/* Forced: dark scheme wins over the OS even when the OS prefers light. */
[data-theme="dark"] {
  color-scheme: dark;
  --md-primary: #d0bcff;
  --md-on-primary: #381e72;
  --md-primary-container: #4f378b;
  --md-on-primary-container: #eaddff;
  --md-secondary: #ccc2dc;
  --md-on-secondary: #332d41;
  --md-secondary-container: #4a4458;
  --md-on-secondary-container: #e8def8;
  --md-tertiary: #efb8c8;
  --md-on-tertiary: #492532;
  --md-error: #f2b8b5;
  --md-on-error: #601410;
  --md-error-container: #8c1d18;
  --md-on-error-container: #f9dedc;
  --md-surface: #141218;
  --md-on-surface: #e6e0e9;
  --md-surface-variant: #49454f;
  --md-on-surface-variant: #cac4d0;
  --md-outline: #938f99;
  --md-outline-variant: #49454f;
  --md-sc-lowest: #0f0d13;
  --md-sc-low: #1d1b20;
  --md-sc: #211f26;
  --md-sc-high: #2b2930;
  --md-sc-highest: #36343b;
  --md-sc-bright: #3b383e;
}

/*
 * #53 / C8 — accent color token table (6 preset M3 accents).
 *
 * Clicking a chip sets `data-accent` on <html> (see useAccent.ts) and ONLY the
 * 4 primary-family tokens below change. surface / --md-secondary-container
 * (operator keys) / --md-error-container (AC) are NEVER touched, so the accent
 * is a pure primary-family recolor. Values are hardcoded hex derived from each
 * seed via @material/material-color-utilities' M3 static role mapping
 * (light: T40/T100/T90/T10, dark: T80/T20/T30/T90) — NO runtime color
 * derivation, the library stays out of the bundle (design-review P1).
 *
 * Purple = the frozen baseline: its values are byte-identical to the :root /
 * [data-theme] blocks above, so the default accent causes no visual regression.
 *
 * Scheme resolution mirrors the theme's own 3 layers so the accent is correct
 * no matter how light/dark is reached (forced OR system/OS):
 *   Layer 1 — bare [data-accent] + [data-accent][data-theme="dark"]: the DARK
 *             tokens. The 2-attribute selector (0,2,0) also out-specifies the
 *             OS-light media rule in layer 3, so a FORCED dark beats OS light.
 *   Layer 2 — [data-accent][data-theme="light"]: the LIGHT tokens for a forced
 *             light theme (0,2,0 beats layer 1's bare 0,1,0).
 *   Layer 3 — @media (prefers-color-scheme: light) [data-accent]: the LIGHT
 *             tokens for SYSTEM theme while the OS prefers light. Placed LAST
 *             so, at equal (0,1,0) specificity, it beats layer 1's bare rule by
 *             source order. (System + OS-dark falls through to layer 1.)
 *
 * All rules live in <html>'s cascade; they only ever override the 4 tokens.
 */

/* --- Layer 1: DARK tokens (system/OS-dark baseline + forced dark) --------- */
[data-accent="purple"],
[data-accent="purple"][data-theme="dark"] {
  --md-primary: #d0bcff;
  --md-on-primary: #381e72;
  --md-primary-container: #4f378b;
  --md-on-primary-container: #eaddff;
}
[data-accent="blue"],
[data-accent="blue"][data-theme="dark"] {
  --md-primary: #abc7ff;
  --md-on-primary: #002f66;
  --md-primary-container: #004590;
  --md-on-primary-container: #d7e2ff;
}
[data-accent="green"],
[data-accent="green"][data-theme="dark"] {
  --md-primary: #84d6bf;
  --md-on-primary: #00382d;
  --md-primary-container: #005142;
  --md-on-primary-container: #a0f2da;
}
[data-accent="rose"],
[data-accent="rose"][data-theme="dark"] {
  --md-primary: #ffb0c9;
  --md-on-primary: #640035;
  --md-primary-container: #8e004c;
  --md-on-primary-container: #ffd9e3;
}
[data-accent="orange"],
[data-accent="orange"][data-theme="dark"] {
  --md-primary: #ffb77f;
  --md-on-primary: #4e2600;
  --md-primary-container: #6f3900;
  --md-on-primary-container: #ffdcc3;
}
[data-accent="gray"],
[data-accent="gray"][data-theme="dark"] {
  --md-primary: #c7c6c6;
  --md-on-primary: #303031;
  --md-primary-container: #464747;
  --md-on-primary-container: #e3e2e2;
}

/* --- Layer 2: LIGHT tokens (forced light theme) --------------------------- */
[data-accent="purple"][data-theme="light"] {
  --md-primary: #6750a4;
  --md-on-primary: #ffffff;
  --md-primary-container: #eaddff;
  --md-on-primary-container: #21005d;
}
[data-accent="blue"][data-theme="light"] {
  --md-primary: #005cbc;
  --md-on-primary: #ffffff;
  --md-primary-container: #d7e2ff;
  --md-on-primary-container: #001b3f;
}
[data-accent="green"][data-theme="light"] {
  --md-primary: #076b58;
  --md-on-primary: #ffffff;
  --md-primary-container: #a0f2da;
  --md-on-primary-container: #002019;
}
[data-accent="rose"][data-theme="light"] {
  --md-primary: #ae2465;
  --md-on-primary: #ffffff;
  --md-primary-container: #ffd9e3;
  --md-on-primary-container: #3e001e;
}
[data-accent="orange"][data-theme="light"] {
  --md-primary: #914c02;
  --md-on-primary: #ffffff;
  --md-primary-container: #ffdcc3;
  --md-on-primary-container: #2f1500;
}
[data-accent="gray"][data-theme="light"] {
  --md-primary: #5e5e5e;
  --md-on-primary: #ffffff;
  --md-primary-container: #e3e2e2;
  --md-on-primary-container: #1b1c1c;
}

/* --- Layer 3: LIGHT tokens (system theme + OS prefers light) -------------- */
/* Last, so at equal (0,1,0) specificity it overrides layer 1's bare rule. */
@media (prefers-color-scheme: light) {
  [data-accent="purple"] {
    --md-primary: #6750a4;
    --md-on-primary: #ffffff;
    --md-primary-container: #eaddff;
    --md-on-primary-container: #21005d;
  }
  [data-accent="blue"] {
    --md-primary: #005cbc;
    --md-on-primary: #ffffff;
    --md-primary-container: #d7e2ff;
    --md-on-primary-container: #001b3f;
  }
  [data-accent="green"] {
    --md-primary: #076b58;
    --md-on-primary: #ffffff;
    --md-primary-container: #a0f2da;
    --md-on-primary-container: #002019;
  }
  [data-accent="rose"] {
    --md-primary: #ae2465;
    --md-on-primary: #ffffff;
    --md-primary-container: #ffd9e3;
    --md-on-primary-container: #3e001e;
  }
  [data-accent="orange"] {
    --md-primary: #914c02;
    --md-on-primary: #ffffff;
    --md-primary-container: #ffdcc3;
    --md-on-primary-container: #2f1500;
  }
  [data-accent="gray"] {
    --md-primary: #5e5e5e;
    --md-on-primary: #ffffff;
    --md-primary-container: #e3e2e2;
    --md-on-primary-container: #1b1c1c;
  }
}

* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}

html,
body {
  margin: 0;
  height: 100vh;
  /*
   * issue #59 / decision 4 — viewport overflow fix. The old
   * `overflow:hidden` + flex `align-items:center` combination clipped the
   * shell top AND bottom simultaneously whenever it was taller than the
   * window (classic flex-centering trap: the overflowed top is unreachable
   * by scrolling). Body now scrolls vertically, and centering is done with
   * `margin:auto` on the flex item (#app), which collapses to 0 on overflow
   * so the shell is always fully reachable. This also heals the pre-existing
   * 390x667 clipping.
   */
  overflow-y: auto;
  font-family: var(--md-font);
}

body {
  display: flex;
  justify-content: center;
  /* MD3 surface-container-lowest backdrop for the elevated shell. */
  background: var(--md-sc-lowest);
}

#app {
  /* margin:auto centers the shell vertically; unlike align-items:center it
     never clips the overflowing top, so the page stays scrollable. */
  margin: auto;
}

/*
 * C6 / #51 — prefers-reduced-motion guard (MD3 motion a11y). The app's motion
 * (history-panel slide/fade, copy-toast, memory-row, fold chevron) is real CSS
 * transitions + keyframe animations, so honoring the OS "reduce motion" setting
 * is what completes "MD3 motion". A global cascade-zeroing block is chosen so
 * every current AND future transition/animation is covered (the per-element rule
 * form would have to be remembered for each new animation). `!important` so the
 * guard wins over element-level transitions; durations zero + delays zero. This
 * is a pure additive global guard and changes no normal-motion behaviour.
 */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0s !important;
    transition-delay: 0s !important;
    animation-duration: 0s !important;
    animation-delay: 0s !important;
  }
}
</style>
