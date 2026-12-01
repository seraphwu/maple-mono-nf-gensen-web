# 楓泉等寬 月 · Maple Mono NF GenSen 展示網站

[Maple Mono NF GenSen（楓泉等寬 月）](https://github.com/seraphwu/maple-mono-nf-gensen) 的獨立互動展示網站，部署於 Cloudflare Workers：

🌐 **正式站網址**：[https://maple-mono-nf-gensen.seraphwu.workers.dev/](https://maple-mono-nf-gensen.seraphwu.workers.dev/)

## 特色內容
- **Three.js 2:1 活字外框矩陣**：擷取真實 `glyf` 二次貝茲輪廓，支援 DNA 篩選、滑鼠浮起填色與即時 `10°` 斜體錯切。
- **字形輪廓解剖室**：檢視 `CFF → Cu2Qu → glyf` 節點、控制點、UPM 1000 基準線與全形格中心錨點。
- **2:1 嚴格等寬與連字試打台**：內建點陣稿紙對齊驗證、即時編輯、OpenType 連字與 16 款字重預覽。

## 本機開發

```bash
npm install
npm run dev
```

## 建置正式版

```bash
npm run build
```
