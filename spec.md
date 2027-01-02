# 專案概述
開發一個基於 Vue.js 的簡易計算機組件，支援基本四則運算，並提供運算式（括號優先級）模式。

## 技術棧
- Framework: Vue.js 3 (Composition API, TypeScript)
- Build: Vite + Vitest (unit) + Playwright (e2e)
- Styling: CSS3 (Material Design 3, solid tonal surfaces + elevation; no glass / gradients — see `DESIGN.md`)

## 組件架構
- `Calculator.vue`: 核心組件。
    - `Props`: 無
    - `Emits`: `result-calculated`
    - `Internal State`: 單一表達式字串模型 — `displayValue` (String) 即目前輸入的完整運算式；無獨立的 firstOperand / operator / mode 狀態。
- `lib/calculator.ts`: 單值四則運算 SSOT（`calculate` / `percentage` / `square` / `sqrtOp` / `reciprocal`）；`calculate` / `square` / `sqrtOp` / `reciprocal` 回傳有限數或 `"Error"`，`percentage` 回傳裸數字（n/100 對有限輸入恆有限，由 UI 層負責 guarding）。
- `lib/expression.ts`: 運算式解析器（shunting-yard，支援 `+ - * / ^`、括號、一元正負號；#58 起支援函式 `sin/cos/tan/log/ln/sqrt`（名後必須接 `(`，可巢狀）、常數 `π`/`e`（`2π` 等最小集隱式乘法）、角度模式 `parseExpression(expr, 'deg'|'rad')`，預設 rad，僅影響三角函式）；網域錯誤（log/ln ≤0、sqrt 負數、tan 奇點 |cos x|<1e-14）與非有限結果回 `"Error"`）。

## 邏輯與約束
- 支援加 (+)、減 (-)、乘 (*)、除 (/)、冪 (^，右結合)。
- **錯誤處理**：當除數為 `0`、語法錯誤、或運算結果非有限數（Infinity / NaN，含 rounding 溢出）時，顯示值設為 `"Error"`。
- **百分比**：`%` 鍵為百分比（÷100），非取餘。
- **表達式輸入**：可直接輸入含括號與冪運算的完整運算式（如 `(1+2)*(3+4)`、`2^-3`），按 `=` 交由 shunting-yard 解析器依優先級求值；按 `AC` 歸零。

## 測試需求
- 驗證加法：`5 + 3 = 8`
- 驗證除法（正常）：`10 / 2 = 5`
- 驗證除法（異常）：`10 / 0 = "Error"`
- 驗證運算式：`(1+2)*(3+4) = 21`、`(2+3*4) = 14`、`2^3 = 8`、`2^-3 = 0.125`
- 驗證百分比：`50 % = 0.5`
