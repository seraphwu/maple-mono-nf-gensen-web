import '@master/ui/standalone.css';
import './styles/tokens.css';
import './styles/main.css';
import type { ExtractedFontData, GlyphCategory, MatrixGlyph } from './types';
import { createOutlineMatrix, type MatrixFilter, type OutlineMatrixController } from './components/outlineMatrix';
import { createAnatomyInspector, type AnatomyInspectorController } from './components/anatomyInspector';
import { initWorkbench } from './components/workbench';
import { initWeightStaircase } from './components/weightStaircase';

const CATEGORY_LABELS: Record<GlyphCategory, string> = {
  latin: 'Maple 歐文單格',
  cjk: '源泉圓體全形',
  punct: '台灣居中標點',
  bopomofo: '台灣注音符號',
  nf: 'Nerd Font 圖示',
  ligature: 'GSUB 程式碼連字',
};

const INSTALL_COMMANDS: Record<'scoop' | 'brew', { heroCmd: string; label: string; blockCmd: string }> = {
  scoop: {
    heroCmd:
      'scoop install https://raw.githubusercontent.com/seraphwu/maple-mono-nf-gensen/main/bucket/Maple-Mono-NF-GenSen.json',
    label: 'Scoop 加入 Bucket（後續支援 scoop update 自動更新）',
    blockCmd: `scoop bucket add maple-gensen https://github.com/seraphwu/maple-mono-nf-gensen
scoop install maple-gensen/Maple-Mono-NF-GenSen`,
  },
  brew: {
    heroCmd:
      'brew tap seraphwu/maple-gensen https://github.com/seraphwu/maple-mono-nf-gensen && brew install --cask font-maple-mono-nf-gensen',
    label: 'Homebrew Tap 安裝（macOS 全套 16 款字重，支援 brew upgrade）',
    blockCmd: `brew tap seraphwu/maple-gensen https://github.com/seraphwu/maple-mono-nf-gensen
brew install --cask font-maple-mono-nf-gensen`,
  },
};

const CONFIG_SNIPPETS: Record<string, { file: string; code: string }> = {
  vscode: {
    file: 'VS Code · settings.json',
    code: `{
  "editor.fontFamily": "'Maple Mono NF GenSen', monospace",
  "editor.fontLigatures": true,
  "editor.fontWeight": "400",
  "terminal.integrated.fontFamily": "'Maple Mono NF GenSen'"
}`,
  },
  wt: {
    file: 'Windows Terminal · settings.json',
    code: `{
  "profiles": {
    "defaults": {
      "font": {
        "face": "Maple Mono NF GenSen",
        "size": 12
      }
    }
  }
}`,
  },
  ghostty: {
    file: 'Ghostty · config (macOS / Linux)',
    code: `font-family = Maple Mono NF GenSen
font-size = 14
font-feature = +calt
font-feature = +liga`,
  },
  build: {
    file: 'uv 自行建置 16 款字重',
    code: `uv sync --python 3.12
uv run scripts/download.py
uv run scripts/build.py --all --workers 6
uv run scripts/verify.py`,
  },
};

function initCopyButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetId = btn.dataset.copyTarget;
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (!targetEl) return;

      const text = targetEl.textContent?.trim() ?? '';
      try {
        await navigator.clipboard.writeText(text);
        const orig = btn.textContent ?? '複製';
        btn.textContent = '已複製';
        btn.classList.add('btn-brand', 'is-copied');
        window.setTimeout(() => {
          btn.textContent = orig;
          btn.classList.remove('btn-brand', 'is-copied');
        }, 1600);
      } catch {
        // Fallback selection
        const range = document.createRange();
        range.selectNodeContents(targetEl);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    });
  });
}

function initInstallSwitchers(): void {
  const heroCmdEl = document.getElementById('hero-install-cmd') as HTMLElement;
  const pkgLabelEl = document.getElementById('install-pkg-label') as HTMLElement;
  const pkgBlockEl = document.getElementById('cmd-pkg-install') as HTMLElement;

  const setPlatform = (os: 'scoop' | 'brew') => {
    const data = INSTALL_COMMANDS[os];
    heroCmdEl.textContent = data.heroCmd;
    pkgLabelEl.textContent = data.label;
    pkgBlockEl.textContent = data.blockCmd;

    document.querySelectorAll<HTMLButtonElement>('[data-hero-pkg]').forEach((b) => {
      const active = b.dataset.heroPkg === os;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-install-os]').forEach((t) => {
      const active = t.dataset.installOs === os;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
  };

  document.querySelectorAll<HTMLButtonElement>('[data-hero-pkg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setPlatform(btn.dataset.heroPkg === 'brew' ? 'brew' : 'scoop');
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-install-os]').forEach((tab) => {
    tab.addEventListener('click', () => {
      setPlatform(tab.dataset.installOs === 'brew' ? 'brew' : 'scoop');
    });
  });

  // Auto-select Homebrew on macOS visitors, Scoop on Windows/other
  const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  setPlatform(isMac ? 'brew' : 'scoop');
}

function initConfigTabs(): void {
  const filenameEl = document.getElementById('config-filename') as HTMLElement;
  const codeEl = document.getElementById('config-code') as HTMLElement;

  document.querySelectorAll<HTMLButtonElement>('[data-config]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset.config ?? 'vscode';
      const snippet = CONFIG_SNIPPETS[key];
      if (!snippet) return;
      filenameEl.textContent = snippet.file;
      codeEl.textContent = snippet.code;

      document.querySelectorAll<HTMLButtonElement>('[data-config]').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
    });
  });
}

async function bootstrap(): Promise<void> {
  initWorkbench();
  initWeightStaircase();
  initCopyButtons();
  initInstallSwitchers();
  initConfigTabs();

  let matrixController: OutlineMatrixController | null = null;
  let anatomyController: AnatomyInspectorController | null = null;

  // Theme Toggle (Dark Blueprint <-> Light Foundry Paper)
  const themeBtn = document.getElementById('theme-toggle') as HTMLButtonElement;
  const themeLabel = document.getElementById('theme-toggle-label') as HTMLElement;

  const applyTheme = (theme: 'dark' | 'light') => {
    document.documentElement.setAttribute('data-theme', theme);
    themeLabel.textContent = theme === 'dark' ? '紙本模式' : '深夜藍圖';
    matrixController?.setTheme(theme);
    anatomyController?.redraw();
    try {
      localStorage.setItem('mmnfg-theme', theme);
    } catch {
      // Ignore storage errors
    }
  };

  try {
    const saved = localStorage.getItem('mmnfg-theme');
    if (saved === 'light' || saved === 'dark') {
      applyTheme(saved);
    }
  } catch {
    // Default dark
  }

  themeBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Load real extracted glyph outlines JSON
  const res = await fetch('./data/glyph-outlines.json');
  if (!res.ok) {
    throw new Error(`Failed to load glyph outlines: ${res.status}`);
  }
  const fontData: ExtractedFontData = await res.json();

  // Initialize Anatomy Inspector
  anatomyController = createAnatomyInspector(fontData.anatomy, fontData.metrics);

  // Initialize Three.js 2:1 Glyph Outline Matrix
  const canvas = document.getElementById('outline-matrix-canvas') as HTMLCanvasElement;
  const hudChar = document.getElementById('hud-char') as HTMLElement;
  const hudTitle = document.getElementById('hud-title') as HTMLElement;
  const hudSpec = document.getElementById('hud-spec') as HTMLElement;

  const updateHud = (glyph: MatrixGlyph | null) => {
    if (!glyph) {
      hudChar.textContent = '楓';
      hudTitle.textContent = '移動滑鼠探索真實字型外框';
      hudSpec.textContent = `UPM ${fontData.metrics.upm} · 1200u (2 cells) · 共收錄 ${fontData.metrics.totalGlyphs.toLocaleString()} 字形`;
      return;
    }
    hudChar.textContent = glyph.ch;
    hudTitle.textContent = `${glyph.label} · ${CATEGORY_LABELS[glyph.category]}`;
    hudSpec.textContent = `${glyph.codepoint} · ${glyph.width}u (${glyph.cells} ${glyph.cells === 1 ? 'cell' : 'cells'}) · ${glyph.stats.contours} 輪廓 / ${glyph.stats.onCurve + glyph.stats.offCurve} 點`;
  };

  updateHud(null);

  matrixController = createOutlineMatrix(canvas, fontData.matrixGlyphs, {
    onHover: updateHud,
    onSelect: (glyph) => {
      const matched = anatomyController?.selectByChar(glyph.ch);
      const section = document.getElementById('anatomy');
      if (matched && section) {
        section.scrollIntoView({ behavior: 'smooth' });
      }
    },
  });

  // Matrix filter buttons
  document.querySelectorAll<HTMLButtonElement>('[data-matrix-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = (btn.dataset.matrixFilter ?? 'all') as MatrixFilter;
      matrixController?.setFilter(filter);
      document.querySelectorAll<HTMLButtonElement>('[data-matrix-filter]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  // 10° Italic shear toggle
  const italicBtn = document.getElementById('matrix-italic-toggle') as HTMLButtonElement;
  let italicOn = false;
  italicBtn.addEventListener('click', () => {
    italicOn = !italicOn;
    italicBtn.classList.toggle('is-active', italicOn);
    italicBtn.setAttribute('aria-pressed', String(italicOn));
    matrixController?.setItalic(italicOn);
  });

  // 2:1 Grid toggle
  const gridBtn = document.getElementById('matrix-grid-toggle') as HTMLButtonElement;
  let gridOn = true;
  gridBtn.addEventListener('click', () => {
    gridOn = !gridOn;
    gridBtn.classList.toggle('is-active', gridOn);
    gridBtn.setAttribute('aria-pressed', String(gridOn));
    matrixController?.setShowGrid(gridOn);
  });
}

bootstrap().catch((err) => {
  console.error(err);
});
