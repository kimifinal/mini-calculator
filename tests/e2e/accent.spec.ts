/**
 * 強調色 e2e 護欄 (issue #53 / C8 — 6 顆預設 M3 accent)。
 *
 * 覆蓋 spec (pipeline/accent-color.md §4) 的驗收點:
 *   AC1 — 調色盤觸發鈕在 .top-row 右側群組、緊鄰主題鈕;40×40 視覺 + ≥44 命中;
 *         aria-pressed 同步;zh-TW aria-label(展開強調色/收合強調色);展開中有 active 態。
 *   AC2 — chip 條收合(預設)= 0 高度、版面不位移;展開時 in-flow 把 display 往下推
 *         (非 absolute overlay — #43 教訓);沿用 .memory-row 折疊機制。
 *   AC3 — 恰好 6 顆 chip;390px 視口單列不換行;灰 chip 顯示 #757575、玫瑰紅 #b82d6c;
 *         每顆 chip 有細內框。
 *   AC4 — 選取態 = box-shadow 環(非 outline)+ 些微放大。
 *   AC5 — 點 chip 只改 4 顆 primary 家族 token(精確 hex);surface/運算鍵/AC 不變。
 *   AC6 — `=` 鍵改用 --md-primary/--md-on-primary(含預設紫)。
 *   AC7 — fold-toggle 色調跟隨 accent(color-mix,不再漏紫)。
 *   AC8 — localStorage('calc-accent-v1') 持久化;與 calc-theme-v1 獨立;重載還原。
 *
 * 幾合斷言用 used size(getBoundingClientRect);token 斷言用 resolved value
 * (getComputedStyle),不用 declared 值。主題用 localStorage 強制,確保確定性。
 */
import { test, expect, type Page } from '@playwright/test';

const ACCENT_KEY = 'calc-accent-v1';
const THEME_KEY = 'calc-theme-v1';

const display = (page: Page) => page.getByTestId('display');
const accentToggle = (page: Page) => page.getByTestId('accent-toggle');
const accentRow = (page: Page) => page.getByTestId('accent-row');
const chip = (page: Page, id: string) => page.getByTestId(`accent-chip-${id}`);

// 強制主題(重載生效),讓 token 斷言確定 — 同 theme.spec 的 localStorage 模式。
async function forceTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate(
    (args: { k: string; v: string }) =>
      window.localStorage.setItem(args.k, args.v),
    { k: THEME_KEY, v: theme },
  );
  await page.reload();
  await expect(display(page)).toHaveText('0');
}

// 開啟 chip 條並等摺疊過渡 settled(max-height 穩定),讓幾何斷言量到最終
// 版面 — 固定等待在 headless 平行負載下實測會讀到過渡中的值。
async function openAccent(page: Page) {
  await accentToggle(page).click();
  await waitForStyleSettled(page, '[data-testid="accent-row"]', 'maxHeight');
}

// 讀 <html> 上的 resolved token。
const token = (page: Page, name: string) =>
  page.evaluate(
    (n) =>
      getComputedStyle(document.documentElement)
        .getPropertyValue(n)
        .trim(),
    name,
  );

// hex -> rgb() 正規化(同 sci-mode.spec 的 toRgb),便於與 computed style 比。
function toRgb(color: string): string {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

// 等元素的 computed style 穩定下來再讀。Headless Chromium 推進 CSS transition
// 的延遲不固定(實測 200ms 固定等待仍讀到過渡中的值,如 rgb(199,198,199) 差
// 一個 blue channel),所以不用固定 timeout — 先等過 transition duration,再
// 輪詢到連續 3 次讀值相同為止。box-shadow 的離散跳變(層數不同)也適用。
async function waitForStyleSettled(
  page: Page,
  selector: string,
  prop: 'backgroundColor' | 'boxShadow' | 'maxHeight',
  pseudo = '',
): Promise<string> {
  await page.waitForTimeout(160); // 先覆蓋 0.12s/0.15s 的 on-time transition
  let last: string | null = null;
  let stable = 0;
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const val = await page.evaluate(
      (o: { sel: string; prop: string; pseudo: string }) => {
        const el = document.querySelector(o.sel) as HTMLElement | null;
        if (!el) return null;
        const cs = getComputedStyle(el, o.pseudo || undefined);
        return (cs as unknown as Record<string, string>)[o.prop];
      },
      { sel: selector, prop, pseudo },
    );
    if (val !== null && val === last) {
      if (++stable >= 3) return val;
    } else {
      stable = 0;
      last = val;
    }
    await page.waitForTimeout(60);
  }
  throw new Error(`style never settled: ${selector} ${prop}`);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(display(page)).toHaveText('0');
});

// --- AC1: 觸發鈕 -------------------------------------------------------------

test('AC1 調色調色盤鈕在 top-row 右群、40×40 + ≥44 命中、aria 同步、active 態', async ({
  page,
}) => {
  const t = accentToggle(page);
  await expect(t).toBeVisible();
  // 在 .top-row 內、右群 .top-row-right,與主題鈕同列相鄰。
  await expect(
    t.locator('xpath=ancestor::div[@class="top-row-right"]'),
  ).toHaveCount(1);
  const sibling = await t.evaluate((el) => {
    const next = el.nextElementSibling;
    return next ? next.getAttribute('data-testid') : null;
  });
  expect(sibling).toBe('theme-toggle');

  // 視覺 40×40、::before 命中熱區 ≥44×44(同 ƒ 鈕模式)。
  const box = await t.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const before = getComputedStyle(el, '::before');
    return {
      w: r.width,
      h: r.height,
      hitW: parseFloat(before.width),
      hitH: parseFloat(before.height),
    };
  });
  expect(box.w).toBe(40);
  expect(box.h).toBe(40);
  expect(box.hitW).toBeGreaterThanOrEqual(44);
  expect(box.hitH).toBeGreaterThanOrEqual(44);

  // 初始:收合、aria-pressed=false、aria-label 指「下一個動作」= 展開。
  await expect(t).toHaveAttribute('aria-pressed', 'false');
  await expect(t).toHaveAttribute('aria-label', '展開強調色');
  await expect(accentRow(page)).toBeHidden();

  await t.click();
  await expect(t).toHaveAttribute('aria-pressed', 'true');
  await expect(t).toHaveAttribute('aria-label', '收合強調色');
  await expect(accentRow(page)).toBeVisible();

  // 展開中的 active 態:底色 = resolved --md-primary-container(隨 accent)。
  await forceTheme(page, 'dark');
  await openAccent(page);
  const active = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="accent-toggle"]') as HTMLElement;
    return {
      bg: getComputedStyle(el).backgroundColor,
      cls: el.className,
    };
  });
  expect(active.cls).toContain('accent-toggle--open');
  expect(toRgb(active.bg)).toBe(toRgb(await token(page, '--md-primary-container')));
});

// --- AC2: 摺疊機制 + in-flow 版面 --------------------------------------------

test('AC2 收合=0高度版面不位移;展開 in-flow 把 display 往下推(非 overlay)', async ({
  page,
}) => {
  // 預設收合:0 高度、display 在初始位置。
  const collapsed = await accentRow(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return { h: r.height, pos: st.position, vis: st.visibility };
  });
  expect(collapsed.h).toBe(0);
  expect(collapsed.pos).toBe('static'); // in-flow,非 absolute overlay(#43)
  expect(collapsed.vis).toBe('hidden');

  const d0 = (await display(page).boundingBox())!.y;

  // 展開:等 chip 條的 max-height 摺疊過渡 settled(不用固定等待 — headless
  // 負載下 0.25s 過渡會拖更久,實測固定 350ms 仍讀到過渡中的版面)。
  await accentToggle(page).click();
  await waitForStyleSettled(page, '[data-testid="accent-row"]', 'maxHeight');
  const d1 = (await display(page).boundingBox())!.y;
  // 展開把 display 往下推(in-flow)。
  expect(d1).toBeGreaterThan(d0);

  // 再收合:display 回到原位(版面 byte-identical)。
  await accentToggle(page).click();
  await waitForStyleSettled(page, '[data-testid="accent-row"]', 'maxHeight');
  const d2 = (await display(page).boundingBox())!.y;
  expect(d2).toBe(d0);
  await expect(accentRow(page)).toBeHidden();
});

// --- AC3: 6 顆 chip、單列、種子色、細內框 ------------------------------------

test('AC3 恰好 6 顆 chip;390px 單列不換行;灰#757575/玫瑰紅#b82d6c;細內框', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAccent(page);

  // 恰好 6 顆(v1 無第 7 顆自定義 chip — P1 延後)。
  const chips = page.locator('.accent-chip');
  await expect(chips).toHaveCount(6);

  // 單列不換行:6 顆 chip 同一 y。
  const ys = await chips.evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().y),
  );
  expect(new Set(ys.map((y) => Math.round(y))).size).toBe(1);

  // 種子色(must-fix #2/#3):灰 = #757575、玫瑰紅 = #b82d6c(::before 圓點)。
  const seeds = await chips.evaluateAll((els) =>
    els.map((el) => getComputedStyle(el, '::before').backgroundColor),
  );
  expect(seeds).toContain('rgb(117, 117, 117)'); // #757575
  expect(seeds).toContain('rgb(184, 45, 108)'); // #b82d6c

  // 每顆 chip 都有細內框(inset box-shadow — must-fix #3)。
  const shadows = await chips.evaluateAll((els) =>
    els.map((el) => getComputedStyle(el, '::before').boxShadow),
  );
  for (const s of shadows) expect(s).toContain('inset');

  // 每顆 chip 命中範圍 ≥44×44(AC9)。
  const sizes = await chips.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height };
    }),
  );
  for (const s of sizes) {
    expect(s.w).toBeGreaterThanOrEqual(44);
    expect(s.h).toBeGreaterThanOrEqual(44);
  }
});

// --- AC4: 選取態 = box-shadow 環(非 outline)+ 放大 ---------------------------

test('AC4 選取 chip 用 box-shadow 環 + 放大,outline 保留給 focus', async ({
  page,
}) => {
  await openAccent(page);
  // 預設選取紫。比較「選取 vs 未選取」兩顆 chip 的 ::before。
  await expect(chip(page, 'purple')).toHaveAttribute('aria-pressed', 'true');

  const sel = await chip(page, 'purple').evaluate((el) => {
    const st = getComputedStyle(el, '::before');
    return { shadow: st.boxShadow, transform: st.transform };
  });
  const unsel = await chip(page, 'gray').evaluate((el) => {
    const st = getComputedStyle(el, '::before');
    return { shadow: st.boxShadow, transform: st.transform };
  });

  // 選取態多一層外環(box-shadow,非 outline)+ 些微放大;未選取只有細內框。
  expect(sel.shadow).not.toBe(unsel.shadow);
  expect(sel.shadow).toContain('inset'); // 內框保留
  expect(sel.transform).not.toBe('none'); // scale(1.08)
  expect(unsel.transform).toBe('none');

  // 點藍 chip:選取態轉移(aria-pressed + 環)。
  await chip(page, 'blue').click();
  await expect(chip(page, 'blue')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'purple')).toHaveAttribute('aria-pressed', 'false');
  // ::before 的 0.15s box-shadow 過渡(settled 輪詢,不用固定等待)。
  const blueSel = await waitForStyleSettled(
    page,
    '[data-testid="accent-chip-blue"]',
    'boxShadow',
    '::before',
  );
  expect(blueSel).toBe(sel.shadow); // 同款環

  // 選取環不用 outline — blur 後 chip 的 outline 為 none(outline 留給
  // :focus-visible,must-fix #4)。
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const outline = await chip(page, 'blue').evaluate((el) =>
    getComputedStyle(el).outlineStyle,
  );
  expect(outline).toBe('none');
});

// --- AC5/AC6: token 覆蓋 + `=` 鍵 remap --------------------------------------

test('AC5 點 chip 只改 4 顆 primary token(精確 hex);surface/運算是/AC 不變', async ({
  page,
}) => {
  await forceTheme(page, 'dark');
  const frozen = {
    surface: await token(page, '--md-surface'),
    sec: await token(page, '--md-secondary-container'),
    err: await token(page, '--md-error-container'),
    onSurface: await token(page, '--md-on-surface'),
  };
  expect(await token(page, '--md-primary')).toBe('#d0bcff'); // 預設紫 dark

  await openAccent(page);
  await chip(page, 'blue').click();
  // 等 = 鍵的 0.12s background 過渡 settled 再讀(headless 延遲不固定)。
  await waitForStyleSettled(page, 'button[data-label="="]', 'backgroundColor');

  // data-accent 上根元素。
  expect(
    await page.evaluate(() => document.documentElement.dataset.accent),
  ).toBe('blue');

  // 4 顆 primary 家族 token = spec §3 精確值(藍 dark)。
  expect(await token(page, '--md-primary')).toBe('#abc7ff');
  expect(await token(page, '--md-on-primary')).toBe('#002f66');
  expect(await token(page, '--md-primary-container')).toBe('#004590');
  expect(await token(page, '--md-on-primary-container')).toBe('#d7e2ff');

  // 凍結 token 不變(surface/運算鍵/AC/on-surface)。
  expect(await token(page, '--md-surface')).toBe(frozen.surface);
  expect(await token(page, '--md-secondary-container')).toBe(frozen.sec);
  expect(await token(page, '--md-error-container')).toBe(frozen.err);
  expect(await token(page, '--md-on-surface')).toBe(frozen.onSurface);

  // AC6:`=` 鍵吃 --md-primary/--md-on-primary(不再是 container)。
  const eq = await page.evaluate(() => {
    const el = document.querySelector('button[data-label="="]') as HTMLElement;
    const st = getComputedStyle(el);
    return { bg: st.backgroundColor, fg: st.color };
  });
  expect(toRgb(eq.bg)).toBe('rgb(171, 199, 255)'); // #abc7ff 藍 dark primary
  expect(toRgb(eq.fg)).toBe('rgb(0, 47, 102)'); // #002f66 on-primary

  // P5:memory 鍵隨 accent(--md-primary-container)。
  const mem = await page.evaluate(() => {
    const el = document.querySelector('button[data-label="M+"]') as HTMLElement;
    return getComputedStyle(el).backgroundColor;
  });
  expect(toRgb(mem)).toBe('rgb(0, 69, 144)'); // #004590
});

test('AC6 `=` 鍵 remap 適用所有 accent 含預設紫(dark/light 皆吃 primary)', async ({
  page,
}) => {
  await forceTheme(page, 'dark');
  // 預設紫 dark:= 吃 primary #d0bcff(而非 container #4f378b)。
  const eqDark = await page.evaluate(() => {
    const el = document.querySelector('button[data-label="="]') as HTMLElement;
    return getComputedStyle(el).backgroundColor;
  });
  expect(toRgb(eqDark)).toBe('rgb(208, 188, 255)');

  await forceTheme(page, 'light');
  const eqLight = await page.evaluate(() => {
    const el = document.querySelector('button[data-label="="]') as HTMLElement;
    return getComputedStyle(el).backgroundColor;
  });
  expect(toRgb(eqLight)).toBe('rgb(103, 80, 164)'); // #6750a4 紫 light primary

  // 灰 accent(dark):= 仍有主按鈕層級(與運算鍵底色不同 — must-fix #3)。
  await forceTheme(page, 'dark');
  await openAccent(page);
  await chip(page, 'gray').click();
  // 等 = 鍵底色 settled 再讀(headless 延遲不固定,固定等待實測會讀到過渡值)。
  await waitForStyleSettled(page, 'button[data-label="="]', 'backgroundColor');
  const hierarchy = await page.evaluate(() => {
    const eq = document.querySelector(
      'button[data-label="="]',
    ) as HTMLElement;
    // 除法的 data-label 是 '/'(按鈕字形才是 ÷)。
    const op = document.querySelector(
      'button[data-label="/"]',
    ) as HTMLElement;
    return {
      eq: getComputedStyle(eq).backgroundColor,
      op: getComputedStyle(op).backgroundColor,
    };
  });
  expect(hierarchy.eq).toBe('rgb(199, 198, 198)'); // #c7c6c6 灰 dark primary
  expect(hierarchy.eq).not.toBe(hierarchy.op); // 與運算鍵可區分
});

// --- AC7: P2 color-mix 跟隨 accent(不漏紫)------------------------------------

test('AC7 fold-toggle 色調隨 accent(color-mix,不再硬編碼紫)', async ({
  page,
}) => {
  await forceTheme(page, 'dark');
  await openAccent(page);

  const foldBg = () =>
    page.evaluate(() =>
      getComputedStyle(document.querySelector('.fold-toggle') as HTMLElement)
        .backgroundColor,
    );

  // Chromium 把 color-mix() 的 computed 值序列化成 oklab(L a b / alpha) —
  // 只比 alpha 與「隨 accent 變化」,不比通道字串。Dark 色調 = 18%
  // (must-fix #4:從 12% 提高,讓 accent chevron 在深色表面可讀)。
  const bgPurple = await foldBg();
  expect(bgPurple).toMatch(/\/ 0\.18\)/);

  await chip(page, 'blue').click();
  await waitForStyleSettled(page, '.fold-toggle', 'backgroundColor');
  const bgBlue = await foldBg();
  // 色調必須跟隨 accent:紫/藍兩種 tint 不同。若仍是舊的硬編碼
  // rgba(208,188,255,...),兩者會位元組相同。
  expect(bgBlue).not.toBe(bgPurple);
  expect(bgBlue).toMatch(/\/ 0\.18\)/);

  // Light scheme:色調回到凍結的 12%(media-query / [data-theme] 分支)。
  await forceTheme(page, 'light');
  const bgLight = await foldBg();
  expect(bgLight).toMatch(/\/ 0\.12\)/);
});

// --- AC8: 持久化 + 主題獨立 ---------------------------------------------------

test('AC8 選 accent 持久化到 calc-accent-v1;重載還原;與主題鍵獨立', async ({
  page,
}) => {
  await forceTheme(page, 'dark');
  await openAccent(page);
  await chip(page, 'rose').click();

  // localStorage 寫入(獨立於 calc-theme-v1)。
  const stored = await page.evaluate(
    (k) => window.localStorage.getItem(k),
    ACCENT_KEY,
  );
  expect(stored).toBe('rose');
  const themeStored = await page.evaluate(
    (k) => window.localStorage.getItem(k),
    THEME_KEY,
  );
  expect(themeStored).toBe('dark'); // 主題鍵未被 accent 操作碰到

  // 重載:accent 還原(data-accent + chip 選取態),但 chip 條回到收合(不持久)。
  await page.reload();
  await expect(display(page)).toHaveText('0');
  expect(
    await page.evaluate(() => document.documentElement.dataset.accent),
  ).toBe('rose');
  await expect(chip(page, 'rose')).toHaveAttribute('aria-pressed', 'true');
  await expect(accentRow(page)).toBeHidden();

  // 玫瑰紅 dark token 生效。
  expect(await token(page, '--md-primary')).toBe('#ffb0c9');
});