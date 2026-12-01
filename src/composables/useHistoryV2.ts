/**
 * useHistoryV2.ts — extension composable for the B4 history-panel enhancement
 * (issue #56).
 *
 * Wraps `useHistory()` and adds:
 *  - `searchTerm` / `filteredEntries` — client-side, case-insensitive search
 *    over the expression string.
 *  - `exportCsv()` — download the current entries as a CSV file
 *    (`calc-history-YYYY-MM-DD.csv`, UTF-8 BOM, columns
 *    timestamp, expression, result).
 *  - a per-entry ISO-8601 timestamp, persisted in a PARALLEL localStorage map
 *    (`calc-history-v2`) so the original `calc-history-v1` payload (owned by
 *    `useHistory`, the SSOT-ish v1 format) stays untouched and old entries that
 *    predate the timestamp keep working (their timestamp column is empty).
 *
 * Backward compatibility:
 *  - `useHistory.ts` is NEVER modified.
 *  - New entries are written to BOTH the v1 list (a string, via the wrapped
 *    `record`) AND the v2 timestamp map, so v1 consumers see the same data and
 *    v2 consumers get a timestamp.
 *  - An old v1 entry with no v2 timestamp exports an empty timestamp column.
 *
 * This file never touches the arithmetic SSOT (`src/lib/*`).
 */
import { ref, computed, type Ref, type ComputedRef } from 'vue';
import {
  useHistory,
  type HistoryEntry,
  STORAGE_KEY,
} from './useHistory';

// The v1 list key (re-exported for symmetry / tests). The v2 map is a SEPARATE
// key so we never rewrite the v1 payload.
export const TIMESTAMP_KEY = 'calc-history-v2';

// Re-export the v1 key so consumers/tests can reference both keys from here
// without importing useHistory directly. This does NOT change the v1 payload.
export { STORAGE_KEY } from './useHistory';

/** A parallel entry-string → ISO-8601-timestamp map. */
type TimestampMap = Record<string, string>;

/** Read the v2 timestamp map without ever throwing (mirrors useHistory guards). */
function readTimestamps(): TimestampMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(TIMESTAMP_KEY);
    if (raw === null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      // Keep only string→string entries; drop anything malformed.
      const out: TimestampMap = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
      return out;
    }
    return {};
  } catch {
    return {}; // corrupt payload — start fresh
  }
}

/** Write the v2 timestamp map; a no-op when storage is unavailable. */
function writeTimestamps(map: TimestampMap): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(TIMESTAMP_KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable or over quota — ignore */
  }
}

/** Clear the v2 timestamp map (paired with the v1 clear). */
function clearTimestamps(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(TIMESTAMP_KEY);
  } catch {
    /* ignore */
  }
}

/** Build the per-entry `calc-history-YYYY-MM-DD.csv` filename (local date). */
function csvFilename(now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  return `calc-history-${y}-${m}-${d}.csv`;
}

/** CSV-escape a single field: wrap in quotes, doubling any embedded quotes. */
function csvField(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/** Split a stored line ("<expr> = <result>") into its expression + result. */
function splitEntry(entry: string): { expression: string; result: string } {
  const eqIndex = entry.lastIndexOf(' = ');
  if (eqIndex === -1) return { expression: entry, result: '' };
  return {
    expression: entry.slice(0, eqIndex),
    result: entry.slice(eqIndex + 3),
  };
}

export function useHistoryV2() {
  const { entries, record: recordV1, clear: clearV1 } = useHistory();

  // The parallel timestamp map, loaded up-front from v2 storage so a refreshed
  // page already shows timestamps for entries it recorded in a previous session.
  const timestamps = ref<TimestampMap>(readTimestamps());

  // --- search ---------------------------------------------------------------
  const searchTerm = ref('');

  const filteredEntries: ComputedRef<HistoryEntry[]> = computed(() => {
    const term = searchTerm.value.trim();
    if (term === '') return entries.value;
    const lower = term.toLowerCase();
    return entries.value.filter((e: string) => e.toLowerCase().includes(lower));
  });

  // --- record / clear (wrapped to also keep the v2 map in sync) -------------
  // `record` writes the string to v1 (unchanged behaviour) and a per-entry ISO
  // timestamp to the v2 map in the same call, so the two stores stay consistent.
  function record(line: HistoryEntry): void {
    recordV1(line);
    const map = { ...timestamps.value };
    map[line] = new Date().toISOString();
    timestamps.value = map;
    writeTimestamps(map);
  }

  function clear(): void {
    clearV1();
    timestamps.value = {};
    clearTimestamps();
  }

  /**
   * Export the current entries as a CSV file download.
   *
   * Columns (UTF-8 BOM prefix): `timestamp, expression, result`. An entry with
   * no v2 timestamp (e.g. a legacy v1 string) gets an empty timestamp field.
   * The file is named `calc-history-YYYY-MM-DD.csv` (local date).
   *
   * Returns `true` on success, `false` when storage / download is unavailable
   * (e.g. `window` is undefined, or `URL.createObjectURL` throws).
   */
  function exportCsv(): boolean {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;

      const header = '"timestamp","expression","result"';
      const rows: string[] = [];

      for (const entry of entries.value) {
        const { expression, result } = splitEntry(entry);
        const ts = timestamps.value[entry] ?? '';
        rows.push([csvField(ts), csvField(expression), csvField(result)].join(','));
      }

      const csv = '\uFEFF' + [header, ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', csvFilename());
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return true;
    } catch {
      return false;
    }
  }

  return {
    entries,
    record,
    clear,
    searchTerm,
    filteredEntries,
    exportCsv,
    timestamps,
    TIMESTAMP_KEY,
    STORAGE_KEY,
  };
}
