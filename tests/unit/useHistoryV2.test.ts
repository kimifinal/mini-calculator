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
