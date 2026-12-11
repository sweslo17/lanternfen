# 接手《燈苔小徑》

先讀 [README](README.md) 和 [開發紀錄](docs/DEVELOPMENT.md)。從 `index.html` 的腳本順序追到 `src/main.js`，再修改對應模組。

## 開發規則

- 維持現在的靜態網頁架構。遵守 SOLID 和 DRY，優先重用現有的步態、鏡頭和互動邏輯。
- 遊戲規則放在 `world.js`、`battle.js` 或 `grove.js`。存檔由 `save.js` 管理。繪圖模組讀取狀態，介面模組更新 DOM，`main.js` 連接輸入與場景。
- 新場景和角色使用原創繪製素材，沿用斜俯視構圖、水彩和色鉛筆質感。Canvas 負責繪圖與短特效，CSS 負責介面。
- 保留相對資源路徑和檔名大小寫。網站會部署在 GitHub Pages 的專案子路徑。
- 發佈內容限遊戲原始碼、素材、測試和接手文件。注意 `main` 更新會觸發公開網站部署。
- 如果加入 Python 工具，使用 Poetry 管理相依性，透過 `poetry run` 執行 Python 或 pytest。

## 驗證

執行 `node --test`。修改輸入、畫法或素材時，再用桌面鍵盤和手機觸控試玩受影響的流程。驗證順序見[開發紀錄](docs/DEVELOPMENT.md#驗證清單)。
