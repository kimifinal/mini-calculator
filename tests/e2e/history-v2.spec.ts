/**
 * End-to-end tests for the B4 history-panel enhancements (issue #56).
 *
 * These drive the *production* preview build (see playwright.config.ts webServer)
 * in real Chromium, exercising the two new affordances on the history panel:
 *
 *   S1 — the search bar filters the visible history to matching entries and
 *        clearing it restores the full list (case-insensitive substring over the
 *        "<expr> = <result>" line).
 *   S2 — the "export CSV" button triggers a download named
 *        calc-history-YYYY-MM-DD.csv whose bytes are a UTF-8-BOM-prefixed CSV
 *        with the spec's column order (timestamp, expression, result) and a row
 *        per recorded entry carrying its per-entry ISO-8601 timestamp.
 *
 * A history line is recorded as a side effect of pressing "=", so every path
 * below first computes one or two expressions to populate the panel — the real
 * user path. No node built-ins are needed: the exact CSV bytes are captured by
 * intercepting URL.createObjectURL in-page (the real URL is still returned, so
 * the download itself still fires and its filename is assertable).
 */
import { test, expect, type Page } from '@playwright/test';

const display = (page: Page) => page.getByTestId('display');
const historyToggle = (page: Page) =>
  page.locator('button[data-test="history-toggle"]');
const searchInput = (page: Page) =>
  page.locator('input[data-test="history-search"]');
const exportBtn = (page: Page) =>
  page.locator('button[data-test="history-export-csv"]');
const entries = (page: Page) =>
  page.locator('[data-test="history-entry"]');
const emptyState = (page: Page) => page.locator('.history-empty');

// Click an on-screen key by its data-label (same helper the other e2e uses).
async function press(page: Page, label: string) {
  await page.locator(`button[data-label="${label}"]`).first().click();
}

// Compute `a op b` on-screen: type the digits, the operator, the digits, then
// "=". Recording a history line ("<a> <op> <b> = <result>") is a side effect.
async function compute(page: Page, a: string, op: string, b: string) {
  for (const ch of a) await press(page, ch);
  await press(page, op);
  for (const ch of b) await press(page, ch);
  await press(page, '=');
}

test.beforeEach(async ({ page }) => {
  // Intercept the Blob that exportCsv() hands to URL.createObjectURL so the test
  // can assert on the exact CSV bytes without touching the filesystem. The real
  // object URL is still returned, so the browser download (and its filename)
  // still happens — we only add a read side-channel.
  await page.addInitScript(() => {
    const w = window as unknown as { __csvBytes?: Promise<ArrayBuffer> };
    const real = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob: Blob) => {
      // Capture the RAW bytes (not blob.text()): the latter runs TextDecoder,
      // which strips the leading UTF-8 BOM, so the BOM check must read bytes.
      w.__csvBytes = blob.arrayBuffer();
      return real(blob);
    };
  });

  await page.goto('/');
  // Fresh load: display 0, history panel closed.
  await expect(display(page)).toHaveText('0');
});

// --- S1: search bar --------------------------------------------------------

test('S1: the search bar filters history; clearing it restores all', async ({
  page,
}) => {
  // Record two distinct lines: "5 + 3 = 8" then "10 - 4 = 6".
  await compute(page, '5', '+', '3');
  await compute(page, '10', '-', '4');

  // Open the panel; both lines are visible.
  await historyToggle(page).click();
  await expect(entries(page)).toHaveCount(2);

  // A term that only one line contains narrows the list to that one line.
  await searchInput(page).fill('10');
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page).first()).toHaveText('10 - 4 = 6');

  // A non-matching term shows the empty state, not a stale row.
  await searchInput(page).fill('zzz');
  await expect(entries(page)).toHaveCount(0);
  await expect(emptyState(page)).toBeVisible();

  // Clearing the term restores the full list (both lines, newest first).
  await searchInput(page).fill('');
  await expect(entries(page)).toHaveCount(2);
  await expect(emptyState(page)).toBeHidden();
});

// --- S2: CSV export --------------------------------------------------------

test('S2: "export CSV" downloads calc-history-YYYY-MM-DD.csv with the rows', async ({
  page,
}) => {
  // Record two lines to export.
  await compute(page, '5', '+', '3'); // 5 + 3 = 8
  await compute(page, '10', '-', '4'); // 10 - 4 = 6

  await historyToggle(page).click();
  await expect(entries(page)).toHaveCount(2);

  // Clicking the export button both fires the download and stashes the CSV text
  // on the page side-channel installed in beforeEach.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportBtn(page).click(),
  ]);

  // Filename: calc-history-YYYY-MM-DD.csv (local date, so match the shape only).
  expect(download.suggestedFilename()).toMatch(
    /^calc-history-\d{4}-\d{2}-\d{2}\.csv$/,
  );

  // Read the exact bytes the Blob was constructed with.
  const { hasBom, body } = await page.evaluate(async () => {
    const p = (window as unknown as {
      __csvBytes?: Promise<ArrayBuffer>;
    }).__csvBytes;
    if (!p) return { hasBom: false, body: '' };
    const bytes = new Uint8Array(await p);
    const hasBom =
      bytes.length >= 3 &&
      bytes[0] === 0xef &&
      bytes[1] === 0xbb &&
      bytes[2] === 0xbf;
    // Decode; strip a leading UTF-8 BOM explicitly (TextDecoder's ignoreBOM
    // option keeps it rather than dropping it, so don't rely on it).
    let text = new TextDecoder('utf-8').decode(bytes);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return { hasBom, body: text };
  });

  // Filename: calc-history-YYYY-MM-DD.csv (local date, so match the shape only).
  expect(download.suggestedFilename()).toMatch(
    /^calc-history-\d{4}-\d{2}-\d{2}\.csv$/,
  );

  expect(hasBom, 'CSV begins with a UTF-8 BOM (EF BB BF)').toBe(true);

  // Header in the spec's column order.
  expect(body.split('\n')[0]).toBe('"timestamp","expression","result"');

  // A row per recorded entry, expression + result columns populated.
  expect(body).toContain('"5 + 3"');
  expect(body).toContain('"8"');
  expect(body).toContain('"10 - 4"');
  expect(body).toContain('"6"');

  // The per-entry timestamp column carries an ISO-8601 timestamp (new entries).
  expect(body).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
});
