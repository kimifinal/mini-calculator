# Pipeline Spec — B4 歷史面板增強 (#56)

## 目標
現有歷史面板只有「點回重用 + 全清」。補三項：
1. **搜尋**：歷史面板內加搜尋框，即時 filter（比對運算式字串）
2. **CSV 匯出**：下載 CSV（欄位 timestamp, expression, result；UTF-8 BOM；檔名 `calc-history-YYYY-MM-DD.csv`）
3. **時間戳**：每筆歷史加 ISO 8601 timestamp

## 現況
- `useHistory.ts`：存 `string[]`（`"expr = result"`），localStorage key `calc-history-v1`
- `useHistoryV2.ts`（untracked）：已有 `searchTerm` / `filteredEntries` / `exportCsv`，但 timestamp 用單一 `new Date()` 套所有 row
- `Calculator.vue`（modified）：已接 `useHistoryV2`，有 search bar + export button + CSS
- **缺**：per-entry timestamp、unit test、e2e test、commit

## 設計決策

### 時間戳（向下相容）
- `useHistory.ts` 不改（SSOT 護欄 + 現有 localStorage 格式不動）
- `useHistoryV2.ts` 用 **parallel timestamp map**：`localStorage` 存 `calc-history-v2` = `Record<string, string>`（entry string → ISO timestamp）
- 舊 `calc-history-v1` 的 string entry 若無 timestamp → CSV 欄位填 `""`（null 語意）
- 新 entry 記錄時同時寫 v1（string）+ v2（timestamp）

### CSV 匯出
- 檔名：`calc-history-YYYY-MM-DD.csv`（用 `new Date()` 格式化）
- 欄位：`"timestamp","expression","result"`（UTF-8 BOM）
- 無 timestamp 的舊 entry：timestamp 欄留空 `""`
- 回傳 `boolean`（success/fail）

### 搜尋
- 已有：`searchTerm` ref + `filteredEntries` computed（`includes` case-insensitive）
- 保持不變，只需測試

## 驗收表（acceptance）

| # | 測試 | 位置 |
|---|---|---|
| 1 | `searchTerm` 設定後 `filteredEntries` 只含符合的 entry | `tests/unit/useHistoryV2.test.ts` |
| 2 | `searchTerm` 清空後 `filteredEntries` 恢復全數 | 同上 |
| 3 | `exportCsv()` 在 jsdom 回傳 `true`，且產生 Blob | 同上 |
| 4 | `exportCsv()` 在 `window` 不存在時回傳 `false` | 同上 |
| 5 | 新 entry 記錄後 v2 map 有 timestamp | 同上 |
| 6 | 舊 v1 string 無 timestamp → CSV 該欄為 `""` | 同上 |
| 7 | E2E：輸入搜尋 keyword → 歷史 list 只顯示符合 | `tests/e2e/history-v2.spec.ts` |
| 8 | E2E：點「匯出 CSV」→ 觸發下載 | 同上 |

## 約束
- `src/lib/` 0 檔變更（ssot gate）
- `useHistory.ts` 不改
- `useHistoryV2.ts` 可改/擴
- `Calculator.vue` 可微調（已有 B4 改動）
- 測試用 vitest（unit）+ playwright（e2e）

## 檔案清單（預期）
- `src/composables/useHistoryV2.ts`（改：加 timestamp map + 修 CSV 檔名）
- `src/components/Calculator.vue`（已有改動，可能微調）
- `tests/unit/useHistoryV2.test.ts`（新）
- `tests/e2e/history-v2.spec.ts`（新）
