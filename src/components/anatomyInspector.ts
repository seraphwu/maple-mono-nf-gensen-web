import type { AnatomyItem, FontMetrics, GlyphOutline } from '../types';

const WEIGHT_LABELS: Record<string, string> = {
  Thin: '100 Thin',
  Light: '300 Light',
  Regular: '400 Regular',
  Italic: '400 Italic 10°',
  Medium: '500 Medium',
  Bold: '700 Bold',
  ExtraBold: '800 ExtraBold',
};

export interface AnatomyInspectorController {
  selectByChar: (ch: string) => boolean;
  redraw: () => void;
}

export function createAnatomyInspector(
  items: AnatomyItem[],
  metrics: FontMetrics,
): AnatomyInspectorController {
  const pickerEl = document.getElementById('anatomy-picker') as HTMLElement;
  const weightsEl = document.getElementById('anatomy-weights') as HTMLElement;
  const canvas = document.getElementById('anatomy-canvas') as HTMLCanvasElement;
  const titleEl = document.getElementById('anatomy-title') as HTMLElement;
  const noteEl = document.getElementById('anatomy-note') as HTMLElement;
  const metricWidthEl = document.getElementById('metric-width') as HTMLElement;
  const metricCellsEl = document.getElementById('metric-cells') as HTMLElement;
  const metricContoursEl = document.getElementById('metric-contours') as HTMLElement;
  const metricPointsEl = document.getElementById('metric-points') as HTMLElement;

  let activeItem = items[0];
  let activeWeight = 'Regular';
  const layers = {
    fill: true,
    outline: true,
    nodes: true,
    grid: true,
  };

  const renderPicker = () => {
    pickerEl.innerHTML = '';
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `anatomy-chip${item.id === activeItem.id ? ' is-active' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(item.id === activeItem.id));
      btn.innerHTML = `
        <span class="anatomy-chip-char">${item.ch}</span>
        <span class="anatomy-chip-code">${item.codepoint}</span>
      `;
      btn.addEventListener('click', () => {
        activeItem = item;
        if (!activeItem.variants[activeWeight]) {
          activeWeight = Object.keys(activeItem.variants)[0] ?? 'Regular';
        }
        renderPicker();
        renderWeights();
        draw();
      });
      pickerEl.appendChild(btn);
    }
  };

  const renderWeights = () => {
    weightsEl.innerHTML = '';
    const available = Object.keys(activeItem.variants);
    for (const w of available) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = w === activeWeight;
      btn.className = `btn btn-xs weight-pill${active ? ' is-active' : ''}`;
      btn.setAttribute('aria-pressed', String(active));
      btn.textContent = WEIGHT_LABELS[w] ?? w;
      btn.addEventListener('click', () => {
        activeWeight = w;
        renderWeights();
        draw();
      });
      weightsEl.appendChild(btn);
    }
  };

  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.layer as keyof typeof layers;
      layers[key] = !layers[key];
      btn.classList.toggle('is-active', layers[key]);
      btn.setAttribute('aria-pressed', String(layers[key]));
      draw();
    });
  });

  const getCssVar = (name: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const draw = () => {
    const variant: GlyphOutline | undefined =
      activeItem.variants[activeWeight] ?? Object.values(activeItem.variants)[0];
    if (!variant) return;

    titleEl.textContent = activeItem.title;
    noteEl.textContent = activeItem.note;
    metricWidthEl.textContent = `${variant.width} u`;
    metricCellsEl.textContent = `${variant.cells} ${variant.cells === 1 ? 'cell (600u)' : `cells (${variant.cells * 600}u)`}`;
    metricContoursEl.textContent = `${variant.stats.contours} 條`;
    metricPointsEl.textContent = `${variant.stats.onCurve} / ${variant.stats.offCurve}`;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = getCssVar('--bg') || '#0c0f13';
    const ink = getCssVar('--ink') || '#ede9df';
    const inkMuted = getCssVar('--ink-muted') || '#9ca3af';
    const inkFaint = getCssVar('--ink-faint') || '#6c7382';
    const accent = getCssVar('--accent') || '#e05a3a';
    const cyan = getCssVar('--cyan') || '#57c7b2';
    const amber = getCssVar('--amber') || '#e2a84b';
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';

    ctx.save();
    ctx.scale(dpr, dpr);
    const vw = rect.width;
    const vh = rect.height;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    // Coordinate transform: font space (x: 0..advanceWidth, y: descender..ascender) -> canvas
    const totalFontH = metrics.ascender - metrics.descender + 240;
    const totalFontW = Math.max(variant.width, 1200) + 460;
    const scale = Math.min((vh * 0.84) / totalFontH, (vw * 0.86) / totalFontW);

    const originX = vw * 0.5 - (variant.width * 0.5) * scale;
    const originY = vh * 0.5 + ((metrics.ascender + metrics.descender) * 0.5) * scale;

    const toX = (fx: number) => originX + fx * scale;
    const toY = (fy: number) => originY - fy * scale;

    // 1. Blueprint Metric & 2:1 Cell Grid
    if (layers.grid) {
      ctx.lineWidth = 1;

      // Subtle 100-unit drafting grid
      ctx.strokeStyle = isLight ? 'rgba(20, 24, 30, 0.05)' : 'rgba(237, 233, 223, 0.045)';
      ctx.beginPath();
      for (let fx = -600; fx <= variant.width + 600; fx += 100) {
        const px = toX(fx);
        ctx.moveTo(px, 0);
        ctx.lineTo(px, vh);
      }
      for (let fy = -400; fy <= 1100; fy += 100) {
        const py = toY(fy);
        ctx.moveTo(0, py);
        ctx.lineTo(vw, py);
      }
      ctx.stroke();

      // Horizontal metric lines
      const hLines: Array<[number, string, string]> = [
        [metrics.ascender, `Ascender ${metrics.ascender}`, inkFaint],
        [metrics.capHeight, `Cap ${metrics.capHeight}`, inkFaint],
        [metrics.xHeight, `x-height ${metrics.xHeight}`, inkFaint],
        [0, 'Baseline 0', accent],
        [metrics.descender, `Descender ${metrics.descender}`, inkFaint],
      ];

      ctx.font = '11px "Maple Mono NF GenSen", monospace';
      for (const [fy, label, col] of hLines) {
        const py = toY(fy);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = fy === 0 ? 0.55 : 0.25;
        if (fy !== 0) ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(16, py);
        ctx.lineTo(vw - 16, py);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = fy === 0 ? accent : inkFaint;
        ctx.fillText(label, 18, py - 5);
      }

      // Vertical 600u cell boundaries
      const cellTop = toY(metrics.ascender);
      const cellBot = toY(metrics.descender);
      for (let c = 0; c <= variant.cells; c++) {
        const fx = c * 600;
        const px = toX(fx);
        const isEdge = c === 0 || c === variant.cells;
        ctx.save();
        ctx.strokeStyle = isEdge ? accent : cyan;
        ctx.globalAlpha = isEdge ? 0.65 : 0.42;
        if (!isEdge) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(px, cellTop - 16);
        ctx.lineTo(px, cellBot + 18);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = isEdge ? accent : cyan;
        ctx.fillText(`${fx}u`, px + 4, cellTop - 20);
      }

      // Full-width cell center crosshair (amber diamond)
      const centerX = toX(variant.width * 0.5);
      const centerY = toY((metrics.ascender + metrics.descender) * 0.5);
      ctx.save();
      ctx.strokeStyle = amber;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(centerX - 10, centerY);
      ctx.lineTo(centerX + 10, centerY);
      ctx.moveTo(centerX, centerY - 10);
      ctx.lineTo(centerX, centerY + 10);
      ctx.stroke();
      ctx.translate(centerX, centerY);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();

      // Advance width dimension bracket at bottom
      const brY = cellBot + 24;
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.fillStyle = inkMuted;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(toX(0), brY);
      ctx.lineTo(toX(variant.width), brY);
      ctx.moveTo(toX(0), brY - 5);
      ctx.lineTo(toX(0), brY + 5);
      ctx.moveTo(toX(variant.width), brY - 5);
      ctx.lineTo(toX(variant.width), brY + 5);
      ctx.stroke();
      const dimLabel = `Advance Width = ${variant.width}u (${variant.cells} ${variant.cells === 1 ? 'cell' : 'cells'})`;
      const tw = ctx.measureText(dimLabel).width;
      ctx.fillText(dimLabel, toX(variant.width * 0.5) - tw * 0.5, brY + 15);
      ctx.restore();
    }

    // Build shared glyph Path2D
    const glyphPath = new Path2D();
    for (const contour of variant.contours) {
      for (const seg of contour) {
        if (seg[0] === 'M') glyphPath.moveTo(toX(seg[1]), toY(seg[2]));
        else if (seg[0] === 'L') glyphPath.lineTo(toX(seg[1]), toY(seg[2]));
        else if (seg[0] === 'Q') glyphPath.quadraticCurveTo(toX(seg[1]), toY(seg[2]), toX(seg[3]), toY(seg[4]));
        else if (seg[0] === 'C')
          glyphPath.bezierCurveTo(
            toX(seg[1]),
            toY(seg[2]),
            toX(seg[3]),
            toY(seg[4]),
            toX(seg[5]),
            toY(seg[6]),
          );
        else if (seg[0] === 'Z') glyphPath.closePath();
      }
    }

    // 2. Solid Fill Layer
    if (layers.fill) {
      ctx.save();
      ctx.fillStyle = ink;
      ctx.globalAlpha = layers.outline || layers.nodes ? (isLight ? 0.14 : 0.16) : 0.92;
      ctx.fill(glyphPath, 'nonzero');
      ctx.restore();
    }

    // 3. Crisp Wireframe Outline Layer
    if (layers.outline) {
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(glyphPath);
      ctx.restore();
    }

    // 4. TrueType Quadratic Bézier Nodes & Off-Curve Control Handles
    if (layers.nodes) {
      for (const contour of variant.contours) {
        let prevX = 0;
        let prevY = 0;

        for (const seg of contour) {
          if (seg[0] === 'M') {
            prevX = toX(seg[1]);
            prevY = toY(seg[2]);
            ctx.fillStyle = accent;
            ctx.fillRect(prevX - 2.6, prevY - 2.6, 5.2, 5.2);
          } else if (seg[0] === 'L') {
            prevX = toX(seg[1]);
            prevY = toY(seg[2]);
            ctx.fillStyle = accent;
            ctx.fillRect(prevX - 2.4, prevY - 2.4, 4.8, 4.8);
          } else if (seg[0] === 'Q') {
            const cx = toX(seg[1]);
            const cy = toY(seg[2]);
            const ex = toX(seg[3]);
            const ey = toY(seg[4]);

            // Tangent handle lines
            ctx.save();
            ctx.strokeStyle = cyan;
            ctx.globalAlpha = 0.45;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(prevX, prevY);
            ctx.lineTo(cx, cy);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.restore();

            // Off-curve control point (cyan circle)
            ctx.save();
            ctx.strokeStyle = cyan;
            ctx.fillStyle = bg;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            // On-curve endpoint (vermilion square)
            ctx.fillStyle = accent;
            ctx.fillRect(ex - 2.2, ey - 2.2, 4.4, 4.4);

            prevX = ex;
            prevY = ey;
          }
        }
      }
    }

    ctx.restore();
  };

  const ro = new ResizeObserver(draw);
  ro.observe(canvas);

  renderPicker();
  renderWeights();
  draw();

  return {
    selectByChar(ch: string) {
      const found = items.find((it) => it.ch === ch);
      if (!found) return false;
      activeItem = found;
      if (!activeItem.variants[activeWeight]) {
        activeWeight = Object.keys(activeItem.variants)[0] ?? 'Regular';
      }
      renderPicker();
      renderWeights();
      draw();
      return true;
    },
    redraw: draw,
  };
}
