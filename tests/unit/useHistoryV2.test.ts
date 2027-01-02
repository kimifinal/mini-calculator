/**
 * Unit tests for `useHistoryV2` (B4 / issue #56).
 *
 * Covers the 6 acceptance criteria:
 *   #1  searchTerm set   -> filteredEntries holds only matching entries
 *   #2  searchTerm clear -> filteredEntries restores all entries
 *   #3  exportCsv() in jsdom returns true and produces a CSV Blob
 *   #4  exportCsv() when `window` is undefined returns false
 *   #5  recording a new entry writes a timestamp into the v2 map
 *   #6  an old v1 entry with no timestamp exports an empty timestamp column
 *
 * Backward-compat guard: these never touch `src/lib/*` and never rely on
 * `useHistory.ts` changing — the v1 payload and the v2 timestamp map are kept
 * in two separate localStorage keys.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  useHistoryV2,
  TIMESTAMP_KEY,
  STORAGE_KEY,
} from '../../src/composables/useHistoryV2';

// --- helpers ---------------------------------------------------------------

/** Wipe both the v1 list and the v2 timestamp map between tests. */
function clearStorage(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  window.localStorage.removeItem(TIMESTAMP_KEY);
}

interface ExportResult {
  ok: boolean;
  /** The `download` attribute set on the anchor (the CSV filename). */
  download: string | null;
  /** The full CSV text (BOM + header + rows), captured from the Blob. */
  csv: string | null;
  /** The Blob handed to `URL.createObjectURL`, or null when none was made. */
  blob: Blob | null;
}

/**
 * Drive `exportCsv()` in jsdom, where `URL.createObjectURL` is not implemented.
 *
 * - Spies on the `Blob` constructor to capture the exact CSV text.
 * - Stubs `URL.createObjectURL` / `revokeObjectURL` so the download path runs.
 * - Captures the created `<a>` element to read its `download` (filename) attr.
 */
async function runExport(
  history: ReturnType<typeof useHistoryV2>,
): Promise<ExportResult> {
  let blobArg: Blob | null = null;
  let lastAnchor: HTMLAnchorElement | null = null;
  const csvParts: string[] = [];

  // --- URL.createObjectURL / revokeObjectURL (jsdom does not implement them) ---
  const urlAny = URL as unknown as {
    createObjectURL?: (b: Blob) => string;
    revokeObjectURL?: (url: string) => void;
  };
  const origCreate = urlAny.createObjectURL;
  const origRevoke = urlAny.revokeObjectURL;
  urlAny.createObjectURL = (b: Blob) => {
    blobArg = b;
    return 'blob:mock-url';
  };
  urlAny.revokeObjectURL = () => {};

  // jsdom's Blob has no `.text()`, so wrap the global Blob to capture the exact
  // CSV text that exportCsv() hands to it (`new Blob([csv], ...)`).
  const realBlob = (globalThis as { Blob: unknown }).Blob;
  (globalThis as { Blob: unknown }).Blob = class extends ((realBlob as any) as new (
    p: BlobPart[],
    o?: BlobPropertyBag,
  ) => Blob) {
    constructor(parts: BlobPart[], options?: BlobPropertyBag) {
      super(parts, options);
      for (const p of parts)
        csvParts.push(typeof p === 'string' ? p : String(p));
    }
  };

  // The anchor's click() would make jsdom try to "navigate" to the blob: URL
  // (a loud not-implemented warning). We capture everything we need without it.
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = () => {};

  // --- capture the created <a> so we can read its `download` (filename) ---
  const origCreateEl: typeof document.createElement =
    document.createElement.bind(document);
  const createOverride = ((tag: string, ...rest: unknown[]) => {
    const el = (origCreateEl as (t: string, ...r: unknown[]) => Element)(
      tag,
      ...rest,
    );
    if (tag === 'a') lastAnchor = el as HTMLAnchorElement;
    return el;
  }) as typeof document.createElement;
  document.createElement = createOverride;

  let ok = false;
  try {
    ok = history.exportCsv();
  } finally {
    document.createElement = origCreateEl;
    HTMLAnchorElement.prototype.click = origClick;
    (globalThis as { Blob: unknown }).Blob = realBlob;
    if (origCreate !== undefined) urlAny.createObjectURL = origCreate;
    if (origRevoke !== undefined) urlAny.revokeObjectURL = origRevoke;
  }

  // The anchor persists (detached but referenced), so its `download` attribute
  // — set before `click()` — is still readable.
  const download = lastAnchor
    ? (lastAnchor as HTMLAnchorElement).getAttribute('download')
    : null;

  // The Blob is constructed as `new Blob([csv], ...)` — join the captured parts.
  const csv = csvParts.length > 0 ? csvParts.join('') : null;

  return { ok, download, csv, blob: blobArg };
}

beforeEach(() => {
  clearStorage();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// --- #1 & #2: search -------------------------------------------------------

describe('useHistoryV2 — search', () => {
  it('#1: setting searchTerm filters filteredEntries to matching entries', () => {
    const history = useHistoryV2();
    history.record('5 + 3 = 8');
    history.record('10 - 4 = 6');
    expect(history.filteredEntries.value).toHaveLength(2);

    // Case-insensitive substring match over the expression string.
    history.searchTerm.value = '10';
    expect(history.filteredEntries.value).toEqual(['10 - 4 = 6']);
    expect(history.filteredEntries.value).toHaveLength(1);
  });

  it('#2: clearing searchTerm restores the full entry list', () => {
    const history = useHistoryV2();
    history.record('5 + 3 = 8');
    history.record('10 - 4 = 6');

    history.searchTerm.value = '10';
    expect(history.filteredEntries.value).toHaveLength(1);

    // Clearing restores every entry (order preserved: newest first).
    history.searchTerm.value = '';
    expect(history.filteredEntries.value).toEqual(['10 - 4 = 6', '5 + 3 = 8']);
  });
});

// --- #3: CSV export in jsdom ----------------------------------------------

describe('useHistoryV2 — CSV export', () => {
  it('#3: exportCsv() in jsdom returns true and produces a CSV Blob', async () => {
    const history = useHistoryV2();
    history.record('5 + 3 = 8');

    const { ok, download, csv, blob } = await runExport(history);

    expect(ok).toBe(true);
    // A Blob was handed to the download path.
    expect(blob).toBeInstanceOf(Blob);
    expect(blob!.type).toContain('text/csv');

    // Filename: calc-history-YYYY-MM-DD.csv
    expect(download).toMatch(/^calc-history-\d{4}-\d{2}-\d{2}\.csv$/);

    // Content: UTF-8 BOM + header in the spec's column order + a data row.
    expect(csv).not.toBeNull();
    expect(csv!.charCodeAt(0)).toBe(0xfeff); // BOM
    const body = csv!.slice(1);
    expect(body.split('\n')[0]).toBe('"timestamp","expression","result"');
    // The recorded entry appears as a row with a real timestamp.
    const dataLine = body.split('\n')[1];
    expect(dataLine).toMatch(/^"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    expect(dataLine).toContain('"5 + 3"');
    expect(dataLine).toContain('"8"');
  });
});

// --- #4: exportCsv when window is undefined --------------------------------

describe('useHistoryV2 — exportCsv guard', () => {
  it('#4: exportCsv() returns false when window is unavailable', () => {
    const history = useHistoryV2();
    history.record('5 + 3 = 8');

    // Simulate a non-browser environment (e.g. SSR / no DOM).
    vi.stubGlobal('window', undefined);
    try {
      expect(history.exportCsv()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// --- #5: new entry records a timestamp in the v2 map ----------------------

describe('useHistoryV2 — per-entry timestamps', () => {
  it('#5: recording a new entry writes a timestamp into the v2 map', () => {
    const history = useHistoryV2();
    history.record('5 + 3 = 8');

    // The v2 timestamp map (a separate key) now holds an ISO-8601 timestamp
    // for the new entry.
    const raw = window.localStorage.getItem(TIMESTAMP_KEY);
    expect(raw).not.toBeNull();
    const map = JSON.parse(raw as string) as Record<string, string>;
    expect(map['5 + 3 = 8']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });
});

// --- #6: legacy v1 entry -> empty timestamp column ------------------------

describe('useHistoryV2 — backward compatibility', () => {
  it('#6: an old v1 entry with no timestamp exports an empty timestamp column', async () => {
    // Seed an old v1 payload with NO parallel v2 timestamp map.
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['10 - 4 = 6']));
    // calc-history-v2 is absent on purpose.

    const history = useHistoryV2();
    expect(history.entries.value).toEqual(['10 - 4 = 6']);

    const { ok, csv } = await runExport(history);
    expect(ok).toBe(true);
    expect(csv).not.toBeNull();

    const body = csv!.slice(1); // strip BOM
    const header = body.split('\n')[0];
    const dataLine = body.split('\n')[1];

    // Header unchanged (timestamp is the first column).
    expect(header).toBe('"timestamp","expression","result"');
    // The timestamp field is empty: the row starts with `""` then a comma.
    expect(dataLine).toMatch(/^"",/);
    // The expression and result columns are still populated.
    expect(dataLine).toContain('"10 - 4"');
    expect(dataLine).toContain('"6"');
  });
});

// --- SCI-4（issue #61）：科學表達式進歷史 -----------------------------------

describe('useHistoryV2 — SCI-4 科學條目', () => {
  // #7：記錄科學條目會同時寫入 v1 字串陣列（payload 格式不變）與 v2 時間戳 map。
  it('#7: 記錄 sin(30) = 0.5 會雙寫 v1 清單與 v2 時間戳 map', () => {
    const history = useHistoryV2();
    history.record('sin(30) = 0.5');

    // v1 payload：JSON 字串陣列（frozen 契約，格式不得改變）。
    const v1Raw = window.localStorage.getItem(STORAGE_KEY);
    expect(v1Raw).not.toBeNull();
    expect(JSON.parse(v1Raw as string)).toEqual(['sin(30) = 0.5']);

    // v2 map：同一條目帶 ISO-8601 時間戳（獨立 key，不改寫 v1 payload）。
    const v2Raw = window.localStorage.getItem(TIMESTAMP_KEY);
    expect(v2Raw).not.toBeNull();
    const map = JSON.parse(v2Raw as string) as Record<string, string>;
    expect(map['sin(30) = 0.5']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  // #8：模擬重新載入——新的 composable 實例從兩個 storage key 還原條目與時間戳。
  it('#8: 重新載入後科學條目與時間戳都還在（v1+v2 持久化）', () => {
    const first = useHistoryV2();
    first.record('sin(30) = 0.5');
    first.record('log(100) = 2');

    // 重新載入（等同 reload）：從 localStorage 讀回最新在前的清單。
    const second = useHistoryV2();
    expect(second.entries.value).toEqual(['log(100) = 2', 'sin(30) = 0.5']);
    expect(second.timestamps.value['sin(30) = 0.5']).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
    );
    expect(second.timestamps.value['log(100) = 2']).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
    );
  });

  // #9：搜尋是 case-insensitive 子字比對，'sin' 與 'SIN' 都要命中科學條目。
  it('#9: 搜尋 sin / SIN（不分大小寫）命中 sin(30) = 0.5', () => {
    const history = useHistoryV2();
    history.record('sin(30) = 0.5');
    history.record('5 + 3 = 8');

    history.searchTerm.value = 'sin';
    expect(history.filteredEntries.value).toEqual(['sin(30) = 0.5']);

    history.searchTerm.value = 'SIN';
    expect(history.filteredEntries.value).toEqual(['sin(30) = 0.5']);

    // 清空搜尋字會還原完整清單。
    history.searchTerm.value = '';
    expect(history.filteredEntries.value).toHaveLength(2);
  });

  // #10：splitEntry 以最後一個 " = " 切欄——'sin(30) = 0.5' 的 expression 是
  // 'sin(30)'（含括號原樣保留）、result 是 '0.5'，CSV 兩欄都完整。
  it('#10: CSV 將 sin(30) = 0.5 正確切成 expression 與 result 兩欄', async () => {
    const history = useHistoryV2();
    history.record('sin(30) = 0.5');

    const { ok, csv } = await runExport(history);
    expect(ok).toBe(true);
    expect(csv).not.toBeNull();

    const body = csv!.slice(1); // 去掉 BOM
    const dataLine = body.split('\n')[1];
    // expression 欄含括號原樣輸出；result 欄是 0.5。
    expect(dataLine).toContain('"sin(30)"');
    expect(dataLine).toContain(',"0.5"');
    // 欄位數正確：timestamp、expression、result 三欄（以 "," 分隔）。
    expect(dataLine.split('","')).toHaveLength(3);
  });

  // #11：csvField 對含逗號／引號的表達式正確 escape——引號翻倍、整欄包引號，
  // 未來多引數函式（如 f(1, "x")）不會裂欄。
  it('#11: CSV escape 含逗號與引號的表達式（引號翻倍、不裂欄）', async () => {
    const history = useHistoryV2();
    // 直接記錄一列含逗號與雙引號的未來型條目（多引數函式）。
    history.record('f(1, "x") = 2');

    const { ok, csv } = await runExport(history);
    expect(ok).toBe(true);

    const body = csv!.slice(1);
    const dataLine = body.split('\n')[1];
    // 逗號與引號都被包在一對引號內；內部引號以 "" 翻倍。
    expect(dataLine).toContain('"f(1, ""x"")"');
    expect(dataLine).toContain(',"2"');
    // 仍是三欄：timestamp、expression、result。
    expect(dataLine.split('","')).toHaveLength(3);
  });
});
