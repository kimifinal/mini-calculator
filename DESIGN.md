# DESIGN.md — mini-calculator (Material Design 3, dark baseline)

Frozen visual SSOT for the calculator UI. Coder + Designer consume these tokens;
never hand-edit colors in component CSS — reference a token here. Values are the
MD3 *baseline dark* scheme from <https://m3.material.io/foundations/color/baseline>
(fetched 2026-10).

## Overview

Minimal instrument surface. Tonal dark canvas, single purple accent, expressive
rounded-square keys, soft elevation. No gradients, no glass. The display is the
hero; buttons recede.

## Colors

| Token | Hex | Role |
|---|---|---|
| `--md-primary` | `#d0bcff` | Accent (equals focus, chevron, selection) |
| `--md-on-primary` | `#381e72` | Text/icon on primary |
| `--md-primary-container` | `#4f378b` | `=` filled button bg |
| `--md-on-primary-container` | `#eaddff` | `=` button text |
| `--md-secondary-container` | `#4a4458` | operator (`+ − × ÷ % ± ( )`) bg |
| `--md-on-secondary-container` | `#e8def8` | operator button text |
| `--md-error-container` | `#8c1d18` | `AC` destructive button bg |
| `--md-on-error-container` | `#f9dedc` | `AC` button text |
| `--md-surface` | `#141218` | base surface |
| `--md-on-surface` | `#e6e0e9` | primary text / number key text |
| `--md-surface-variant` | `#49454f` | dividers |
| `--md-on-surface-variant` | `#cac4d0` | secondary text / labels |
| `--md-outline` | `#938f99` | outline |
| `--md-outline-variant` | `#49454f` | subtle dividers |
| `--md-sc-lowest` | `#0f0d13` | page backdrop (`body`) |
| `--md-sc-low` | `#1d1b20` | calculator shell bg |
| `--md-sc` | `#211f26` | — |
| `--md-sc-high` | `#2b2930` | elevated controls / clear pill |
| `--md-sc-highest` | `#36343b` | number keys + history panel bg |

### Light theme (M3 baseline light scheme, B3 / #39)

The dark values above are the frozen DEFAULT (preserved for existing behaviour
and e2e). Light is layered on top in `src/App.vue`: a
`@media (prefers-color-scheme: light)` block follows the OS, and two higher-
specificity `[data-theme="light"]` / `[data-theme="dark"]` attribute layers let
the JS toggle override the system choice. `src/lib/` is untouched. The toggle
button cycles `light → dark → system` and persists to
`localStorage('calc-theme-v1')`; `system` removes the attribute (follow OS).

| Token | Light hex | Role |
|---|---|---|
| `--md-primary` | `#6750a4` | Accent (equals focus, chevron, selection) |
| `--md-on-primary` | `#ffffff` | Text/icon on primary |
| `--md-primary-container` | `#eaddff` | `=` filled button bg |
| `--md-on-primary-container` | `#21005d` | `=` button text |
| `--md-secondary` | `#625b71` | secondary |
| `--md-on-secondary` | `#ffffff` | Text/icon on secondary |
| `--md-secondary-container` | `#e8def8` | operator (`+ − × ÷ % ± ( )`) bg |
| `--md-on-secondary-container` | `#1d192b` | operator button text |
| `--md-tertiary` | `#7d5260` | tertiary |
| `--md-on-tertiary` | `#ffffff` | Text/icon on tertiary |
| `--md-error` | `#b3261e` | error |
| `--md-on-error` | `#ffffff` | Text/icon on error |
| `--md-error-container` | `#f9dedc` | `AC` destructive button bg |
| `--md-on-error-container` | `#410e0b` | `AC` button text |
| `--md-surface` | `#fef7ff` | base surface |
| `--md-on-surface` | `#1d1b20` | primary text / number key text |
| `--md-surface-variant` | `#e7e0ec` | dividers |
| `--md-on-surface-variant` | `#49454f` | secondary text / labels |
| `--md-outline` | `#79747e` | outline |
| `--md-outline-variant` | `#cac4d0` | subtle dividers |
| `--md-sc-lowest` | `#ffffff` | page backdrop (`body`) |
| `--md-sc-low` | `#f7f2fa` | calculator shell bg |
| `--md-sc` | `#f3edf7` | — |
| `--md-sc-high` | `#ece6f0` | elevated controls / clear pill |
| `--md-sc-highest` | `#e6e0e9` | number keys + history panel bg |
| `--md-sc-bright` | `#fef7ff` | sc-bright |

**Theme toggle (issue B3 / #39)** — a circular MD3 icon button in the shell's
**top-right** corner, mirroring the top-left clock (`history-toggle`). It
`data-testid="theme-toggle"` + `data-label="theme"`; the glyph
(`☀` light / `☾` dark / `A` system) shows the *current* mode and the
`aria-label` names the *next* action (`'切換為淺色'` / `'切換為深色'` /
`'跟隨系統主題'`, zh-TW). Logic lives in `src/composables/useTheme.ts` (SSOT
`src/lib/*` untouched).

## Typography

Family: `Roboto / Google Sans` (system fallback). Display: 54px weight 300,
tabular-nums. Buttons: 26px. Accent emphasis: weight 500–600.

## Shapes (corner radius)

- Calculator shell: **36px** (large)
- Keys + keys: **26px** (expressive rounded square, *not* full circle)
- History panel: **28px**
- Icon toggle / clear: circle / pill

## Elevation

MD3 standard shadows on the shell and panel:
`0 1px 2px rgba(0,0,0,.6), 0 8px 24px 4px rgba(0,0,0,.5), 0 24px 48px 12px rgba(0,0,0,.45)`.

## Components

| Component | Token mapping |
|---|---|
| Number / dot / backspace key | bg `--md-sc-highest`, text `--md-on-surface`, radius 26 |
| Operator key (`+ − × ÷ % ± ( )`) | bg `--md-secondary-container`, text `--md-on-secondary-container` |
| `=` key | bg `--md-primary-container`, text `--md-on-primary-container` |
| `AC` key | bg `--md-error-container`, text `--md-on-error-container` |
| Clock toggle | bg `--md-secondary-container`, text `--md-on-secondary-container`, circle |
| History panel | bg `--md-sc-highest`, radius 28, elevation shadow |
| History selection | `rgba(208,188,255,.14)` bg + `1.5px` primary inset border |
| Current-expression bar | bg `rgba(208,188,255,.10)`, value `--md-on-primary-container` |
| Fold toggle (icon chevron) | 28px circle, bg `rgba(208,188,255,.12)` (hover `.22`), icon `--md-primary` stroke 2.2 |
| Memory key (`M+ M- MR MC`) | bg `--md-primary-container`, text `--md-on-primary-container` (purple) |
| Science key (`x² √ 1/x xʸ`) | bg `--md-secondary-container`, text `--md-on-secondary-container`, radius 26 |

## Memory keys + fold toggle (issue #14)

A foldable cluster of 4 memory keys sits ABOVE the keypad and is the ONLY
visual change when *expanded*; when **folded** the keypad layout is identical to
the baseline (zero change to existing keys/positions). State is persisted to
`localStorage` (`calc-mem-v1` value, `calc-mem-fold-v1` fold), reloaded in the
composable at setup — no flash. Logic lives in `src/composables/useMemory.ts`
(the arithmetic SSOT `src/lib/*` is untouched).

- **Fold toggle** — a circular, icon-only chevron on its own row (`.fold-row`)
  *between* the preview line and the keyboard, **left-aligned**.
  - Size **28px** (smaller than the 40px history toggle = "secondary"); it never
    grows the folded layout.
  - Background `rgba(208,188,255,.12)` (a tonal tint of `--md-primary`
    `#d0bcff`); hover `.22`. Icon = `--md-primary`, stroke-width **2.2**.
  - **Folded** (default): chevron points DOWN, `transform: rotate(0deg)`.
    **Expanded**: chevron **rotates 180°** (points UP), `transition:
    transform 0.25s ease`.
  - `aria-label` follows state — `'展開記憶鍵'` (folded) / `'收合記憶鍵'`
    (expanded); `aria-expanded` synced (`false` folded / `true` expanded).
    **No hint dot** (dropped).
- **Memory row** (`.memory-row`) — grid `repeat(4, 1fr)`, gap 10px (matches the
  keypad). Slides in via `max-height` + `opacity`, **0.25s**. Collapsed (folded)
  => 0 height / `opacity 0`, so the folded layout is unchanged.
  - Keys **M+ / M- / MR / MC**, each `--md-primary-container` bg /
    `--md-on-primary-container` text (purple, distinct from numbered keys and
    operators).
  - `data-label` exactly `M+`, `M-`, `MR`, `MC`; the toggle carries
    `data-testid="fold-toggle"`.
- **Semantics** — `M+`/`M-` add/subtract the *current display value* (evaluated
  through the `parseExpression` SSOT); `MR` loads memory into the display like a
  history tap (`justEvaluated=true`, fresh next digit); `MC` sets memory to 0.

## Science keys (issue #36 / B2)

A permanent 4-key row `x² √ 1/x xʸ` sits **above** the keypad (same width/grid
as the keypad, `--md-secondary-container` bg / `--md-on-secondary-container`
text), so folding or the existing 21-key layout stay byte-identical. The three
unary ops **apply immediately** to the current number on the display — no
trailing `=` needed — mirroring `%`: each result is round-tripped through the
same `Math.round((x + Number.EPSILON) * 1e12) / 1e12` guard the main `=` path
uses, latching `justEvaluated=true` so the next digit (and any stray `=`) starts
fresh. A domain error latches the display to `Error` instead: `√` of a negative
radicand and `1/x` of `0`. `xʸ` does **not** evaluate — it **appends the
RIGHT-ASSOCIATIVE binary power operator `^`** into the expression string. The
shunting-yard parser (`src/lib/expression.ts`) treats `^` as right-associative
with precedence above `* /` (4, just below the unary tier 3), so `2^3^2` groups
as `2^(3^2) = 512`, not `(2^3)^2 = 64`. `^` flows through `calculate()`
(`Math.pow`) and the parser's `evalRPN`, so the whole expression — including
mixed `+ − × ÷ ^` and parentheses — still evaluates on `=`.

## Do's and Don'ts

- Do reference `--md-*` tokens; don't hard-code hex in component CSS.
- Do keep keys as rounded squares (26px); don't revert to full circles.
- Don't add gradients or glassmorphism (removed from history panel).
- The `AC` red is intentional (MD3 destructive convention) — don't silently
  recolor without a confirmed design change.

## Layout (real, 25 keys — science row + 21-key, 7 rows × 4 cols)

```
x²   √    1/x   xʸ
AC   ±    ( )   %
÷    7    8    9
×    4    5    6
−    1    2    3
+    0    .    ⌫
=
```


---

# DESIGN.md 增量片段 — Science mode (issue #59 / SCI-2)

> 待使用者確認 mockup 後，將本段附加至 repo 根目錄 `DESIGN.md`。
> Token 值取自運行中 app 的 `getComputedStyle`（light 與 dark 皆已驗證，與
> `App.vue` 的 `@media (prefers-color-scheme: light)` / `[data-theme]` 區塊一致，無漂移）。

## Science mode toggle + function key rows (issue #59 / SCI-2)

科學模式由 header 的 **ƒ 切換鈕**控制；開啟時在既有 sci-row 之下插入兩列
**緊湊函式鍵**（sin cos tan log / ln π e）。基本模式為預設狀態，版面與
#36 完成時 byte-identical（函數鍵列收合為 0 高度）。√ 與 xʸ 已由 #36 提供，
**沿用不重建**。

### Toggle button (ƒ)

| 屬性 | 值 |
|---|---|
| 位置 | `.top-row` 左側、歷史鈕右側（相鄰，gap 8px）；主題鈕維持右上角不動 |
| 形態 | 40×40 圓形 icon button，與 `.history-toggle` / `.theme-toggle` 同 family |
| 字形 | 斜體 `ƒ`（function 記號）；不用文字「科學/基本」（40px 圓鈕放不下） |
| 關（基本模式） | bg `--md-secondary-container`、color `--md-on-secondary-container`（tonal，與歷史/主題鈕同） |
| 開（科學模式） | bg `--md-primary`、color `--md-on-primary`（filled，狀態一眼可辨） |
| hover | bg `--md-sc-high`（比照 `.history-toggle:hover`） |
| 慣例 | `data-label="sci-mode"`、`data-testid="sci-mode-toggle"`；aria-label 採「下一個動作」慣例（關→`切換為科學模式`、開→`切換為基本模式`，比照主題鈕）＋ `aria-pressed` 同步狀態 |
| 持久化 | 建議 `localStorage('calc-sci-mode-v1')`，比照 `calc-theme-v1` / `calc-mem-fold-v1` 模式 |

### Function key rows (科學模式新增)

- **插入位置**：`.sci-row`（x² √ 1/x xʸ，#36）之下、`.buttons`（AC 列）之上。
  理由：#36 的 sci-row 位置跨模式固定不動（新列僅把下方內容往下推），且函式鍵
  與 sci-row 相鄰形成一致的「科學鍵區」；數字鍵盤保持在底部（拇指可達區）。
- **排版**：4+4 兩列（8 鍵），各列 grid `repeat(4, 1fr)`、gap 10px（與鍵盤同）。
  第一列 `sin cos tan log`；第二列 `ln π e DEG/RAD`——末格為 DEG/RAD 切換鍵
  （#59 已實作；#58 的 `parseExpression(expr, angleMode?)` 已支援角度模式）。
  不採「一列 8 鍵」：308px÷8≈38.5px 鍵寬放不下 sin/cos/tan 字樣，且破壞 4 欄網格節奏。
- **鍵尺寸（緊湊列，與主鍵盤不同）**：69.5×**48**（`aspect-ratio:auto; height:48px`）、
  border-radius **16px**、font-size 1.3rem。
  理由：全尺寸正方（69.5×69.5）兩列會使 shell 增高 159px（786.5→945.5px），
  在 844px 高的常見手機視窗溢出更多；48px 緊湊列只增高 **116px**（→902.5px）。
  半徑 16px（非按鍵慣例的 26px）：26px 半徑 套用在 48px 高的鍵上會使上下
  兩角相觸（26+26>48）瀏覽器會自動收斂成膠囊形，偏離「rounded square」語言。
- **Token 對映（沿用 #36 sci row）**：bg `--md-secondary-container`、
  color `--md-on-secondary-container`、font-weight 500。
  class 建議 `btn sci func`（`func` 僅承載緊湊幾何，不動顏色）。
- **data 慣例**：`data-label` = 函式名（`sin` `cos` `tan` `log` `ln` `π` `e`，
  與 #58 parser 的函式/常數名一致）；aria-label 用中文（正弦／餘弦／正切／
  以10為底的對數／自然對數／圓周率／自然常數），比照 `平方`／`平方根` 慣例。
- **收合**：基本模式下面板 `max-height:0; opacity:0; visibility:hidden;
  overflow:hidden`（比照 `.memory-row` 收合機制），折疊時按鍵位置與現狀相同。

### Layout — 科學模式（9 列；基本模式同左表但無第 2–3 列函式列）

```
x²   √    1/x   xʸ
sin  cos  tan   log
ln   π    e    DEG/RAD
AC   ±    ( )   %
÷    7    8     9
×    4    5     6
−    1    2     3
+    0    .     ⌫
=
```

### Viewport 約束（行動版，需求 e）— 實作必讀

Live shell 高 **786.5px**；`body{height:100vh; overflow:hidden}` + flex 置中，
shell 高於視窗時**上下同時被裁**（390×667 現狀已裁切）。科學模式 +116px →
902.5px：在 844px 視窗（iPhone 12/13/14）溢出 58.5px、800px 視窗溢出 102.5px。
**建議伴隨修正**：允許 shell 超過視窗時垂直捲動——`body{overflow-y:auto}` 且
置中改用 `margin:auto`（flex `align-items:center` 在溢出時會裁掉頂部且捲不到，
classic trap）；此修正同時治癒 667px 小螢幕的既有裁切。Display 仍在 shell
頂部、永遠不被鍵列遮擋（#43 教訓：新列為 in-flow，幾何檢查已驗證不重疊）。

### Do's and Don'ts（增補）

- Do 讓 ƒ 鈕的 aria-label 描述「下一個動作」＋ `aria-pressed`（比照主題鈕慣例）。
- Do 緊湊函式鍵用 16px 半徑；**不要**沿用 26px（48px 高鍵上會變膠囊形）。
- Don't 重建 √ / xʸ（#36 已提供）；Don't 在基本模式改變任何既有按鍵位置。
- Don't 把 DEG/RAD 鍵的視覺標籤「統一」成下一個動作——它刻意顯示**目前模式**（`DEG`／`RAD`），與 ƒ 鈕／主題鈕的「下一個動作」慣例不同。這是**刻意的例外**：顯示目前模式符合計算機直覺（使用者習慣在鍵上看到當前角度模式）；aria-label 仍用「下一個動作」（`切換為弧度模式`／`切換為角度模式`）＋ `aria-pressed`。視覺（目前狀態）與朗讀（下一個動作）方向相反是設計所致、不是待修的 bug。（依陪陪設計審查建議記錄，PR #66 / #59。）
- Don't 用 absolute overlay 插入新列（#43 教訓）——一律 in-flow。