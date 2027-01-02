/**
 * 科學模式 UI e2e 護欄 (issue #59 / SCI-2)。
 *
 * 覆蓋：ƒ 切換＋持久化、hit area ≥44×44（used size）、非顏色形狀線索、
 * 函式鍵幾合（48px 高、16px 半徑）、函式/常數 insertion、DEG/RAD 切換＋
 * 計算隨模式變、基本模式收合（byte-identical 版面）、viewport 不裁切
 * （390×667）、dark resolved token 對比、鍵盤操作、歷史相容。
 *
 * 幾合斷言一律用 used size（getBoundingClientRect / getComputedStyle），
 * theme token 用 resolved value（getComputedStyle），不用 declared 值。
 */
import { test, expect, type Page } from '@playwright/test';

const display = (page: Page) => page.getByTestId('display');
const preview = (page: Page) => page.getByTestId('display-preview');

async function press(page: Page, label: string) {
  await page.locator(`button[data-label="${label}"]`).first().click();
}

async function openSci(page: Page) {
  await page.getByTestId('sci-mode-toggle').click();
  // 等收合動畫結束（0.25s），讓幾合斷言量到最終版面。
  await page.waitForTimeout(350);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(display(page)).toHaveText('0');
});

// --- AC1：ƒ 切換鈕 ----------------------------------------------------------

test('AC1 ƒ 鈕存在於 .top-row、點擊開關科學模式、刷新後持久', async ({ page }) => {
  const toggle = page.getByTestId('sci-mode-toggle');
  await expect(toggle).toBeVisible();
  // 在 .top-row 內、與歷史鈕同列
  await expect(toggle.locator('xpath=ancestor::div[@class="top-row"]')).toHaveCount(1);

  // 函式列預設收合
  await expect(page.getByTestId('func-panel')).toBeHidden();

  await toggle.click();
  await expect(page.getByTestId('func-panel')).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // 持久化：刷新後仍是科學模式
  await page.reload();
  await expect(page.getByTestId('func-panel')).toBeVisible();
  await expect(page.getByTestId('sci-mode-toggle')).toHaveAttribute('aria-pressed', 'true');
  const stored = await page.evaluate(() => window.localStorage.getItem('calc-sci-mode-v1'));
  expect(stored).toBe('1');
});

// --- AC2：hit area ≥44×44（used size）--------------------------------------

test('AC2 ƒ 鈕視覺 40×40、點擊熱區 ≥44×44（量 ::before used size）', async ({ page }) => {
  const box = await page.getByTestId('sci-mode-toggle').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const pseudo = getComputedStyle(el, '::before');
    return {
      w: r.width,
      h: r.height,
      pw: parseFloat(pseudo.width),
      ph: parseFloat(pseudo.height),
    };
  });
  expect(box.w).toBeCloseTo(40, 0);
  expect(box.h).toBeCloseTo(40, 0);
  expect(box.pw).toBeGreaterThanOrEqual(44);
  expect(box.ph).toBeGreaterThanOrEqual(44);
});

// --- AC3：非顏色形狀線索 + aria ---------------------------------------------

test('AC3 開狀態有圓點形狀線索、aria-pressed/aria-label 隨狀態', async ({ page }) => {
  const toggle = page.getByTestId('sci-mode-toggle');
  await expect(toggle).toHaveAttribute('aria-label', '切換為科學模式');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  // 關：圓點隱藏
  await expect(toggle.locator('.sci-mode-dot')).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-label', '切換為基本模式');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // 開：圓點可見（非顏色線索）
  await expect(toggle.locator('.sci-mode-dot')).toBeVisible();
});

// --- AC4：兩列函式鍵幾合 ----------------------------------------------------

test('AC4 八鍵存在、鍵高 48px、半徑 16px、grid 4 欄 gap 10px', async ({ page }) => {
  await openSci(page);
  const labels = ['sin', 'cos', 'tan', 'log', 'ln', 'π', 'e', 'angle'];
  for (const l of labels) {
    await expect(page.locator(`button[data-label="${l}"]`)).toBeVisible();
  }
  const geo = await page.locator('button[data-test="func-sin"]').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { w: r.width, h: r.height, radius: cs.borderRadius, font: cs.fontSize };
  });
  expect(geo.h).toBeCloseTo(48, 0);
  expect(geo.radius).toBe('16px');
  expect(parseFloat(geo.font)).toBeCloseTo(1.3 * 16, 0);

  const grid = await page.getByTestId('func-row-1').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { cols: cs.gridTemplateColumns.split(' ').length, gap: cs.gap };
  });
  expect(grid.cols).toBe(4);
  expect(grid.gap).toBe('10px');
});

// --- AC5：DEG/RAD 切換 + 計算隨模式變 ----------------------------------------

test('AC5 DEG 時 sin(30)=0.5、RAD 時 sin(30)≈-0.988；模式持久化', async ({ page }) => {
  await openSci(page);
  const angleKey = page.locator('button[data-test="func-angle"]');
  // 預設 RAD
  await expect(angleKey).toHaveText('RAD');
  await expect(angleKey).toHaveAttribute('aria-label', '切換為角度模式');

  // RAD：sin(30) ≈ -0.988（30 弧度）
  await press(page, 'sin');
  await press(page, '3');
  await press(page, '0');
  await press(page, '( )');
  await press(page, '=');
  expect(await display(page).textContent()).toBe('-0.988031624093');

  // 切到 DEG
  await press(page, 'AC');
  await angleKey.click();
  await expect(angleKey).toHaveText('DEG');
  await expect(angleKey).toHaveAttribute('aria-label', '切換為弧度模式');
  await expect(angleKey).toHaveAttribute('aria-pressed', 'true');

  // DEG：sin(30) = 0.5
  await press(page, 'sin');
  await press(page, '3');
  await press(page, '0');
  await press(page, '( )');
  await press(page, '=');
  expect(await display(page).textContent()).toBe('0.5');

  // 持久化 + 刷新後計算仍用 DEG
  const stored = await page.evaluate(() => window.localStorage.getItem('calc-angle-mode-v1'));
  expect(stored).toBe('deg');
  await page.reload();
  await expect(angleKey).toHaveText('DEG');
  await press(page, 'sin');
  await press(page, '3');
  await press(page, '0');
  await press(page, '( )');
  await press(page, '=');
  expect(await display(page).textContent()).toBe('0.5');
});

// --- AC6：按鍵 insertion ----------------------------------------------------

test('AC6 函式鍵插入 token、常數鍵插入常數', async ({ page }) => {
  await openSci(page);
  await press(page, 'sin');
  expect(await display(page).textContent()).toBe('sin(');
  await press(page, 'AC');
  await press(page, 'ln');
  expect(await display(page).textContent()).toBe('ln(');
  await press(page, 'AC');
  await press(page, 'π');
  expect(await display(page).textContent()).toBe('π');
  await press(page, 'AC');
  await press(page, 'e');
  expect(await display(page).textContent()).toBe('e');
});

// --- AC7：基本模式收合、版面與 #36 相同 --------------------------------------

test('AC7 基本模式函式列收合為 0 高度、AC 列位置不變', async ({ page }) => {
  // 基本模式下量 AC 鍵位置
  const before = await page.locator('button[data-test="ac"]').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, h: r.height };
  });
  const panelBox = await page.getByTestId('func-panel').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { h: r.height, vis: cs.visibility, op: cs.opacity };
  });
  expect(panelBox.h).toBe(0);
  expect(panelBox.vis).toBe('hidden');
  expect(panelBox.op).toBe('0');

  await openSci(page);
  await page.getByTestId('sci-mode-toggle').click(); // 關回去
  await page.waitForTimeout(350);
  const after = await page.locator('button[data-test="ac"]').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, h: r.height };
  });
  expect(after.top).toBeCloseTo(before.top, 0);
  expect(after.h).toBeCloseTo(before.h, 0);
});

// --- AC8：viewport 不裁切（390×667）------------------------------------------

test('AC8 390×667 下文件可垂直捲、頂部 ƒ 鈕 reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 });
  await openSci(page); // 科學模式 shell 更高，確保溢出情境
  const m = await page.evaluate(() => {
    const de = document.documentElement;
    const toggle = document.querySelector('[data-testid="sci-mode-toggle"]');
    const r = toggle?.getBoundingClientRect();
    return {
      scrollable: de.scrollHeight > de.clientHeight || document.body.scrollHeight > window.innerHeight,
      overflowY: getComputedStyle(document.body).overflowY,
      toggleTop: r ? r.top : null,
    };
  });
  expect(m.overflowY).not.toBe('hidden');
  // 文件必須可捲（AC8 驗證文字：390×667 下文件可捲）——只斷言 overflow-y
  // 非 hidden 不夠：future regression 若讓 shell 鎖死捲動（如 html
  // overflow:hidden 或 #app 高度 clamp），viewport 修正（decision 4）就失效。
  expect(m.scrollable).toBe(true);
  // 捲到頂後 ƒ 鈕在視口內（不被裁）
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(m.toggleTop).toBeGreaterThanOrEqual(0);
});

// --- AC9：dark resolved token + 對比 -----------------------------------------

test('AC9 dark 下 filled primary ƒ 對比 ≥4.5:1、secondary-container 層級成立', async ({ page }) => {
  // 用既有主題切換到 dark（resolved value，不是 data-theme attribute）
  await page.getByTestId('theme-toggle').click(); // light
  await page.getByTestId('theme-toggle').click(); // dark
  await openSci(page);

  const res = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const lum = (rgb: string) => {
      const m = rgb.match(/\d+(\.\d+)?/g)!.map(Number);
      const f = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]);
    };
    const toggle = document.querySelector('[data-testid="sci-mode-toggle"]') as HTMLElement;
    const tcs = getComputedStyle(toggle);
    const funcKey = document.querySelector('button[data-test="func-sin"]') as HTMLElement;
    const numKey = document.querySelector('button[data-label="7"]') as HTMLElement;
    const l1 = lum(tcs.backgroundColor);
    const l2 = lum(tcs.color);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return {
      ratio,
      funcBg: getComputedStyle(funcKey).backgroundColor,
      numBg: getComputedStyle(numKey).backgroundColor,
      secContainer: cs.getPropertyValue('--md-secondary-container').trim(),
      // dark 基線錨點：resolved --md-primary token（B3 教訓——斷言 resolved
      // 值，不只看 data-theme attribute；若 var chain 壞掉留在 light，
      // 對比斷言在 light 也過（~6.4:1），這個 token 斷言會先失敗）。
      primaryToken: cs.getPropertyValue('--md-primary').trim(),
    };
  });
  // token 可能是 hex，先正規化成 rgb 再比（dark 基線與層級斷言共用）。
  const toRgb = (c: string) => {
    if (c.startsWith('rgb')) return c.replace(/\s/g, '');
    const m = c.match(/^#([0-9a-f]{6})$/i);
    if (!m) return c;
    const n = parseInt(m[1], 16);
    return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
  };
  expect(res.ratio).toBeGreaterThanOrEqual(4.5);
  // dark 主題釘住：--md-primary 必須解析成 dark 基線 #d0bcff
  // （正規化成 rgb(208,188,255)；light 是 #6750a4，會被這條擋下）。
  expect(toRgb(res.primaryToken)).toBe('rgb(208,188,255)');
  // secondary-container 層級：函式鍵底色＝resolved --md-secondary-container，
  // 且與數字鍵底色不同。
  expect(toRgb(res.funcBg)).toBe(toRgb(res.secContainer));
  expect(toRgb(res.funcBg)).not.toBe(toRgb(res.numBg));
});

// --- AC10：keyboard focusable + Enter/Space 啟動 ------------------------------

test('AC10 函式鍵可 keyboard focus、Enter 啟動；display 為 live region', async ({ page }) => {
  await openSci(page);
  const sinKey = page.locator('button[data-test="func-sin"]');
  await sinKey.focus();
  await expect(sinKey).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await display(page).textContent()).toBe('sin(');

  // Space 啟動 DEG/RAD 鍵
  const angleKey = page.locator('button[data-test="func-angle"]');
  await angleKey.focus();
  await page.keyboard.press(' ');
  await expect(angleKey).toHaveText('DEG');

  // display 是 live region
  await expect(display(page)).toHaveAttribute('aria-live', 'polite');
});

// --- AC11：科學計算進歷史 ----------------------------------------------------

test('AC11 科學模式計算進同一歷史面板', async ({ page }) => {
  await openSci(page);
  await press(page, 'sin');
  await press(page, '3');
  await press(page, '0');
  await press(page, '( )');
  await press(page, '=');
  expect(await display(page).textContent()).toBe('-0.988031624093');

  await page.locator('button[data-test="history-toggle"]').click();
  await expect(page.getByTestId('history-list')).toContainText('sin(30)');
});