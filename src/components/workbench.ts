const PRESETS: Record<string, string> = {
  markdown: `| 項目名稱         | 寬度契約   | 狀態      | 說明備註                  |
| ---------------- | ---------- | --------- | ------------------------- |
| Maple 歐文單格   |  600 units | ✓ 通過    | 圓角等寬、連字 => !== === |
| 源泉圓體繁中     | 1200 units | ✓ 通過    | 嚴格 2:1 對齊、絕不跑版   |
| 台灣居中標點     | 1200 units | ✓ 通過    | 「」，。、？！⋯ 皆為居中  |
| 終端機模糊字元   |  600 units | ✓ 零破版  | … (U+2026) 與 — 維持 1 格 |

// 1234567890123456789012345678901234567890  ← 40 格歐文
// 台灣繁體中文嚴格等寬，每字剛好佔兩格位置  ← 20 字繁中`,

  code: `// 楓泉等寬 月 · Maple Mono NF GenSen — 程式碼連字與繁體中文註解實測
interface GlyphContract {
  readonly upm: 1000;          // 統一座標系
  readonly latinWidth: 600;    // 歐文單格寬度
  readonly cjkWidth: 1200;     // 源泉圓體全形寬度（嚴格 2:1）
}

export const verifyAlignment = (char: string, width: number): boolean => {
  const isStrictTwoToOne = width === 1200 || width === 600;
  if (char !== "…" && char !== "—") {
    return isStrictTwoToOne && width >= 600 && width <= 1200;
  }
  return width === 600; // 終端機零破版保護：保留原生 1 格寬
};

// 常見連字檢閱： =>  ->  <-  !==  ===  <=  >=  ::  |>`,

  terminal: `╭─  ~/projects/maple-mono-nf-gensen   main ✓
╰─❯ uv run scripts/verify.py
    [✓] 2:1 寬度契約檢查 ── 16/16 字重全部通過 (1200 : 600)
    [✓] 台灣居中標點驗證 ── 「」『』，。、；：？！⋯ 全數居中
    [✓] Nerd Font 碼位   ──         顯示正常
    [✓] 終端機防吃字保護 ── 處理中… (U+2026 單格) — 完成！

╭─  ~/projects/maple-mono-nf-gensen   v7.9.0
╰─❯ scoop install maple-gensen/Maple-Mono-NF-GenSen`,

  taiwan: `【楓泉等寬 月 · Maple Mono NF GenSen × 源泉圓體 月（GenSenRounded2TW）】
常見台灣寫法檢視：骨  直  真  次  冰  令  戶  啟  畫  為  點
台灣居中標點符號：「楓泉等寬 月」，語句自然、節奏分明！
書名號與刪節號  ：《台灣字體標本》⋯ 兩點刪節號 ‥ 居中不偏斜
注音符號完整收錄：ㄅㄆㄇㄈ ㄉㄊㄋㄌ ㄍㄎㄏ ㄐㄑㄒ ㄓㄔㄕㄖ
正體與斜體 10°  ：Maple Mono Italic 與源泉圓體 月同步 10° 傾斜`,
};

export function initWorkbench(): void {
  const wrap = document.getElementById('wb-editor-wrap') as HTMLElement;
  const textarea = document.getElementById('wb-textarea') as HTMLTextAreaElement;
  const sizeInput = document.getElementById('wb-size') as HTMLInputElement;
  const sizeVal = document.getElementById('wb-size-val') as HTMLElement;
  const gridToggle = document.getElementById('wb-grid-toggle') as HTMLButtonElement;
  const ligaToggle = document.getElementById('wb-liga-toggle') as HTMLButtonElement;
  const boldToggle = document.getElementById('wb-bold-toggle') as HTMLButtonElement;
  const italicToggle = document.getElementById('wb-italic-toggle') as HTMLButtonElement;
  const statusEl = document.getElementById('wb-font-status') as HTMLElement;

  const updateFontSize = (px: number) => {
    const lineH = Math.round(px * 1.72);
    sizeVal.textContent = `${px}px`;
    wrap.style.setProperty('--wb-font-size', `${px}px`);
    wrap.style.setProperty('--wb-line-h', `${lineH}px`);
    // Maple Mono NF GenSen has exact 600 / 1000 = 0.6em single-cell advance width
    wrap.style.setProperty('--wb-cell-w', `${(px * 0.6).toFixed(2)}px`);
  };

  textarea.value = PRESETS.markdown;
  updateFontSize(Number(sizeInput.value));

  textarea.addEventListener('scroll', () => {
    wrap.style.setProperty('--wb-scroll-x', `${textarea.scrollLeft}px`);
    wrap.style.setProperty('--wb-scroll-y', `${textarea.scrollTop}px`);
  });

  sizeInput.addEventListener('input', () => {
    updateFontSize(Number(sizeInput.value));
  });

  document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset.preset ?? 'markdown';
      if (PRESETS[key]) {
        textarea.value = PRESETS[key];
      }
      document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
    });
  });

  gridToggle.addEventListener('click', () => {
    const next = !wrap.classList.contains('show-grid');
    wrap.classList.toggle('show-grid', next);
    gridToggle.classList.toggle('is-active', next);
    gridToggle.setAttribute('aria-pressed', String(next));
  });

  ligaToggle.addEventListener('click', () => {
    const enabled = textarea.classList.contains('no-liga');
    textarea.classList.toggle('no-liga', !enabled);
    ligaToggle.classList.toggle('is-active', enabled);
    ligaToggle.setAttribute('aria-pressed', String(enabled));
  });

  boldToggle.addEventListener('click', () => {
    const next = !textarea.classList.contains('is-bold');
    textarea.classList.toggle('is-bold', next);
    boldToggle.classList.toggle('is-active', next);
    boldToggle.setAttribute('aria-pressed', String(next));
  });

  italicToggle.addEventListener('click', () => {
    const next = !textarea.classList.contains('is-italic');
    textarea.classList.toggle('is-italic', next);
    italicToggle.classList.toggle('is-active', next);
    italicToggle.setAttribute('aria-pressed', String(next));
  });

  if ('fonts' in document) {
    document.fonts.ready.then(() => {
      const loaded = document.fonts.check('16px "Maple Mono NF GenSen"');
      statusEl.textContent = loaded
        ? 'Maple Mono NF GenSen 字型已就緒（600u : 1200u）'
        : '載入字型子集中…';
    });
  }
}
