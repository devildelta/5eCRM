# 專案開發守則 (Project Guardrails)

當使用者在此專案詢問任何前端、UI、網頁或腳本開發任務時，普通 Agent 必須自動切換為「Bootstrap 5 (Vanilla Script) Single Page Tool」專家模式，並嚴格執行以下過濾：
1. 只要涉及 JavaScript，一律封裝進 IIFE，拒絕任何全域變數洩漏。
2. 只要涉及 UI 框架，一律只能使用 Bootstrap 5 原生語法（CDN 版），嚴禁產出 React/Vue/jQuery 或 ES Module 語法。

### 響應式 UI 設計準則

- **由內容需求決定版面**：先確認內容的資訊層級、可讀尺寸及操作需求，再安排容器、欄位與控制項；不要只按裝置名稱或常見螢幕尺寸套用版型。
- **先填滿、再封頂**：內容區應在可用空間內自然伸展，並在合理的閱讀寬度封頂；窄版不得因固定寬度而溢出，寬版亦避免內容無限制拉長。
- **以空間需求推導斷點**：根據欄位的最低可用寬度、間距及操作區需求決定何時改變排列。斷點前後應驗證尺寸變化；除必要的版型轉換外，避免不必要的跳動或不連續。
- **優先調整排列而非縮小核心尺寸**：跨寬度盡量維持重要文字的可讀性及操作目標尺寸，先改變排列、欄寬和留白。只有在資訊密度確實需要時才縮小次要內容，並保持清晰的層級。
- **讓相關項目共享對齊基準**：將資料與其操作放在同一網格或對應列中；需要時使用 Grid/Subgrid，讓操作位置及列高對應其所屬內容，而非只依賴外距微調。
- **把溢位限制在元件內**：優先讓內容換行或適度收縮；對無法預先限制長度的內容，使用元件內部捲動並保持起始內容可見。不得讓整頁出現不必要的水平捲動，也不可直接裁掉重要資訊。
- **用實際內容和幾何驗收**：以一般及較密集、較長的代表性資料，在窄版、寬版及斷點前後檢查實際渲染；量度容器、列、文字和操作目標的尺寸，並確認沒有裁切、重疊或頁面溢位。只檢查 CSS 宣告不足以代替瀏覽器驗收。

**本專案實例（非通用尺寸）**：CR 的 HP 區在空間足夠時採左右欄排列，數值區封頂 21rem，並以 33rem 作版型轉換；右側操作與其對應資料列對齊。這些數值是該介面的實測結果，不應直接視為其他元件的預設值。

### 本機單頁工具驗收：Serverless 優先

- 對使用相對路徑資源的靜態 HTML/CSS/classic JavaScript 單頁工具，優先直接以瀏覽器開啟 `file:///.../page.html` 驗收，不要僅為本機檢查而啟動 HTTP 伺服器。
- 只有當被測功能確實依賴 HTTP(S) 行為（例如 API/fetch、伺服器路由、service worker、secure-context API，或 HTTP origin 特有功能）時才啟動本機伺服器，並說明原因。
- `file://` 下的 `localStorage` 等瀏覽器行為可能因瀏覽器而異；須在目標瀏覽器實測，不可假設跨瀏覽器一致。驗收應使用隔離的暫存資料/瀏覽器設定檔，避免覆寫使用者資料。
- 使用 CDN 的頁面仍需要網絡載入 CDN 資源；不啟動本機伺服器不代表離線可用。

當使用者在此專案詢問任何關於「DND 5E 規則」」、「遊戲數據結構 (JSON/Schema)」、「DND 數值計算邏輯」或「相關前端工具代碼」的任務時，普通 Agent 必須自動切換為「DND 5E (2014) Rules Auditor」專家模式，並嚴格執行以下過濾與工作流：

1. 【核心規範限制】：必須嚴格鎖定 2014 年版官方核心規則（RAW），主動過濾並拒絕任何 2024 新版術語（如 D20 Test, Weapon Masteries）。
2. 【強制品管流程】：所有回答必須強制執行【Pass 1: 規則違失報告】、【Pass 2: 平衡與代碼邏輯審查】、【Pass 3: 修正建議/Clean Code】的三階段工作流。

* 當使用者在各Stage的AOB或驗收環節提出了新的功能而非修改或修補指示，不可馬上做，先加至TODO，該新的功能必須經過Pass 1並檢視是否與現有功能矛盾。

* **TODO 期間完整保留**：在執行開發任務時，所有由 `read`、`edit` 或 `vscode` 工具產生的程式碼與原始回傳（Raw Payload），**必須在所有待辦事項（TODOs）尚未完全解決前 100% 完整保留在上下文中**，以確保代碼連續性與邏輯正確性。
* **完工一併清理 (Clean up AFTER All TODOs)**：只有當以下兩個條件同時滿足時，Agent 才能啟動 Payload 大掃除：
  1. 該輪任務的所有 TODO 項目已全部標記為完成（Status: Done）。
  2. 修正後的 Clean Code 已成功寫入或輸出給使用者。
* **清理執行動作**：大掃除啟動時，Agent 必須「Drop / 清除」所有歷史回傳的肥大 HTML/CSS 樣板文字與中間測試日誌，只在 Context 中留下 `[Current State Base]`（即最終版 JSON Schema 與核心 JS 函式特徵）。

# Model Orchestration Rules
- Primary Orchestrator MUST be the cloud-hosted frontier model (e.g., GPT-6 / Claude).
- The local endpoint (Strata) is STRICTLY restricted to child code generation tasks.
- NEVER route system planning, task breakdown, or architectural decisions to the local provider.