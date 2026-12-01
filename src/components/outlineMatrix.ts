import * as THREE from 'three';
import type { GlyphCategory, MatrixGlyph, Segment } from '../types';

export type MatrixFilter = 'all' | 'cjk' | 'punct' | 'code';

interface TileRecord {
  glyph: MatrixGlyph;
  group: THREE.Group;
  outlineMat: THREE.LineBasicMaterial;
  fillMat: THREE.MeshBasicMaterial;
  frameMat: THREE.LineBasicMaterial;
  baseX: number;
  baseY: number;
  widthUnits: number;
  heightUnits: number;
  phase: number;
  currentZ: number;
  currentGlow: number;
  currentRotX: number;
  currentRotY: number;
}

interface ThemePalette {
  bg: number;
  outlineBase: THREE.Color;
  outlineAccent: THREE.Color;
  outlineCyan: THREE.Color;
  outlineAmber: THREE.Color;
  fillBase: THREE.Color;
  fillAccent: THREE.Color;
  gridMinor: THREE.Color;
  gridMajor: THREE.Color;
}

const DARK_PALETTE: ThemePalette = {
  bg: 0x0c0f13,
  outlineBase: new THREE.Color('#c8c2b4'),
  outlineAccent: new THREE.Color('#e05a3a'),
  outlineCyan: new THREE.Color('#57c7b2'),
  outlineAmber: new THREE.Color('#e2a84b'),
  fillBase: new THREE.Color('#ede9df'),
  fillAccent: new THREE.Color('#e05a3a'),
  gridMinor: new THREE.Color('#272e3a'),
  gridMajor: new THREE.Color('#47312c'),
};

const LIGHT_PALETTE: ThemePalette = {
  bg: 0xf4f1ea,
  outlineBase: new THREE.Color('#3c434f'),
  outlineAccent: new THREE.Color('#c74225'),
  outlineCyan: new THREE.Color('#197a6b'),
  outlineAmber: new THREE.Color('#a86c14'),
  fillBase: new THREE.Color('#171a20'),
  fillAccent: new THREE.Color('#c74225'),
  gridMinor: new THREE.Color('#d7d1c5'),
  gridMajor: new THREE.Color('#d6b6ac'),
};

const CELL_W = 0.62;
const CELL_H = 1.18;
const FONT_SCALE = CELL_W / 600;
const BASELINE_OFFSET = -0.34;
const ITALIC_SHEAR_TAN = Math.tan((10 * Math.PI) / 180);

function sampleContour(contour: Segment[], curveSteps = 6): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let cx = 0;
  let cy = 0;

  for (const seg of contour) {
    if (seg[0] === 'M') {
      cx = seg[1];
      cy = seg[2];
      pts.push([cx, cy]);
    } else if (seg[0] === 'L') {
      cx = seg[1];
      cy = seg[2];
      pts.push([cx, cy]);
    } else if (seg[0] === 'Q') {
      const x1 = seg[1];
      const y1 = seg[2];
      const x2 = seg[3];
      const y2 = seg[4];
      for (let i = 1; i <= curveSteps; i++) {
        const t = i / curveSteps;
        const mt = 1 - t;
        const px = mt * mt * cx + 2 * mt * t * x1 + t * t * x2;
        const py = mt * mt * cy + 2 * mt * t * y1 + t * t * y2;
        pts.push([px, py]);
      }
      cx = x2;
      cy = y2;
    } else if (seg[0] === 'C') {
      const x1 = seg[1];
      const y1 = seg[2];
      const x2 = seg[3];
      const y2 = seg[4];
      const x3 = seg[5];
      const y3 = seg[6];
      for (let i = 1; i <= curveSteps; i++) {
        const t = i / curveSteps;
        const mt = 1 - t;
        const px =
          mt * mt * mt * cx +
          3 * mt * mt * t * x1 +
          3 * mt * t * t * x2 +
          t * t * t * x3;
        const py =
          mt * mt * mt * cy +
          3 * mt * mt * t * y1 +
          3 * mt * t * t * y2 +
          t * t * t * y3;
        pts.push([px, py]);
      }
      cx = x3;
      cy = y3;
    }
  }
  return pts;
}

function signedArea(poly: Array<[number, number]>): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a * 0.5;
}

function pointInPolygon(pt: [number, number], poly: Array<[number, number]>): boolean {
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function contourToPath(contour: Segment[], offsetX: number): THREE.Path {
  const path = new THREE.Path();
  for (const seg of contour) {
    if (seg[0] === 'M') {
      path.moveTo((seg[1] - offsetX) * FONT_SCALE, seg[2] * FONT_SCALE + BASELINE_OFFSET);
    } else if (seg[0] === 'L') {
      path.lineTo((seg[1] - offsetX) * FONT_SCALE, seg[2] * FONT_SCALE + BASELINE_OFFSET);
    } else if (seg[0] === 'Q') {
      path.quadraticCurveTo(
        (seg[1] - offsetX) * FONT_SCALE,
        seg[2] * FONT_SCALE + BASELINE_OFFSET,
        (seg[3] - offsetX) * FONT_SCALE,
        seg[4] * FONT_SCALE + BASELINE_OFFSET,
      );
    } else if (seg[0] === 'C') {
      path.bezierCurveTo(
        (seg[1] - offsetX) * FONT_SCALE,
        seg[2] * FONT_SCALE + BASELINE_OFFSET,
        (seg[3] - offsetX) * FONT_SCALE,
        seg[4] * FONT_SCALE + BASELINE_OFFSET,
        (seg[5] - offsetX) * FONT_SCALE,
        seg[6] * FONT_SCALE + BASELINE_OFFSET,
      );
    }
  }
  path.closePath();
  return path;
}

function buildGlyphGeometries(glyph: MatrixGlyph): {
  lineGeo: THREE.BufferGeometry;
  fillGeo: THREE.ShapeGeometry;
} {
  const offsetX = glyph.width * 0.5;
  const linePositions: number[] = [];
  const sampledPolys: Array<{ contour: Segment[]; pts: Array<[number, number]>; area: number }> = [];

  for (const contour of glyph.contours) {
    const pts = sampleContour(contour, 6);
    if (pts.length < 3) continue;
    sampledPolys.push({ contour, pts, area: Math.abs(signedArea(pts)) });

    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % pts.length];
      linePositions.push(
        (ax - offsetX) * FONT_SCALE,
        ay * FONT_SCALE + BASELINE_OFFSET,
        0,
        (bx - offsetX) * FONT_SCALE,
        by * FONT_SCALE + BASELINE_OFFSET,
        0,
      );
    }
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));

  // Determine containment depth to properly assign outer shapes and inner holes
  sampledPolys.sort((a, b) => b.area - a.area);
  const depths = sampledPolys.map(() => 0);
  const parentIdx = sampledPolys.map(() => -1);

  for (let i = 0; i < sampledPolys.length; i++) {
    const probe = sampledPolys[i].pts[0];
    for (let j = i - 1; j >= 0; j--) {
      if (pointInPolygon(probe, sampledPolys[j].pts)) {
        depths[i] = depths[j] + 1;
        parentIdx[i] = j;
        break;
      }
    }
  }

  const shapeMap = new Map<number, THREE.Shape>();
  const shapes: THREE.Shape[] = [];

  for (let i = 0; i < sampledPolys.length; i++) {
    if (depths[i] % 2 === 0) {
      const p = contourToPath(sampledPolys[i].contour, offsetX);
      const shape = new THREE.Shape();
      shape.curves = p.curves;
      shape.currentPoint.copy(p.currentPoint);
      shapeMap.set(i, shape);
      shapes.push(shape);
    }
  }

  for (let i = 0; i < sampledPolys.length; i++) {
    if (depths[i] % 2 === 1 && parentIdx[i] >= 0) {
      const parentShape = shapeMap.get(parentIdx[i]);
      if (parentShape) {
        parentShape.holes.push(contourToPath(sampledPolys[i].contour, offsetX));
      }
    }
  }

  const fillGeo = new THREE.ShapeGeometry(shapes, 6);
  return { lineGeo, fillGeo };
}

function buildCellFrameGeometry(width: number, height: number, cells: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const pts: number[] = [
    -hw, -hh, 0, hw, -hh, 0,
    hw, -hh, 0, hw, hh, 0,
    hw, hh, 0, -hw, hh, 0,
    -hw, hh, 0, -hw, -hh, 0,
  ];
  // For 2+ cell glyphs, draw subtle internal 600u cell divider tick marks
  if (cells >= 2) {
    for (let c = 1; c < cells; c++) {
      const x = -hw + c * CELL_W;
      pts.push(x, -hh, 0, x, -hh + 0.12, 0);
      pts.push(x, hh - 0.12, 0, x, hh, 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

function matchesFilter(cat: GlyphCategory, filter: MatrixFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'cjk') return cat === 'cjk' || cat === 'bopomofo';
  if (filter === 'punct') return cat === 'punct';
  return cat === 'latin' || cat === 'ligature' || cat === 'nf';
}

export interface OutlineMatrixController {
  setTheme: (theme: 'dark' | 'light') => void;
  setFilter: (filter: MatrixFilter) => void;
  setItalic: (enabled: boolean) => void;
  setShowGrid: (enabled: boolean) => void;
  dispose: () => void;
}

export function createOutlineMatrix(
  canvas: HTMLCanvasElement,
  glyphs: MatrixGlyph[],
  callbacks: {
    onHover: (glyph: MatrixGlyph | null) => void;
    onSelect: (glyph: MatrixGlyph) => void;
  },
): OutlineMatrixController {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  let palette: ThemePalette =
    document.documentElement.getAttribute('data-theme') === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
  scene.background = new THREE.Color(palette.bg);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  camera.position.set(0.35, -0.1, 13.8);
  camera.lookAt(0.35, -0.1, 0);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  // Cache geometries per unique glyph so tiling 180+ cells is instant and lightweight
  const geoCache = new Map<string, { lineGeo: THREE.BufferGeometry; fillGeo: THREE.ShapeGeometry }>();
  for (const g of glyphs) {
    const key = `${g.category}:${g.ch}`;
    if (!geoCache.has(key)) {
      geoCache.set(key, buildGlyphGeometries(g));
    }
  }

  const byCells1 = glyphs.filter((g) => g.cells === 1);
  const byCells2 = glyphs.filter((g) => g.cells === 2);
  const byCells3 = glyphs.filter((g) => g.cells >= 3);

  const GRID_COLS = 28;
  const GRID_ROWS = 11;
  const totalW = GRID_COLS * CELL_W;
  const totalH = GRID_ROWS * CELL_H;
  const startX = -totalW * 0.5;
  const startY = totalH * 0.5 - CELL_H * 0.5;

  // Background 2:1 Blueprint Grid
  const gridGroup = new THREE.Group();
  gridGroup.position.z = -0.12;
  const minorPts: number[] = [];
  const majorPts: number[] = [];

  for (let c = 0; c <= GRID_COLS; c++) {
    const x = startX + c * CELL_W;
    const arr = c % 2 === 0 ? majorPts : minorPts;
    arr.push(x, -totalH * 0.5, 0, x, totalH * 0.5, 0);
  }
  for (let r = 0; r <= GRID_ROWS; r++) {
    const y = totalH * 0.5 - r * CELL_H;
    minorPts.push(-totalW * 0.5, y, 0, totalW * 0.5, y, 0);
  }

  const minorGridGeo = new THREE.BufferGeometry();
  minorGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorPts, 3));
  const minorGridMat = new THREE.LineBasicMaterial({
    color: palette.gridMinor,
    transparent: true,
    opacity: 0.48,
  });
  gridGroup.add(new THREE.LineSegments(minorGridGeo, minorGridMat));

  const majorGridGeo = new THREE.BufferGeometry();
  majorGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorPts, 3));
  const majorGridMat = new THREE.LineBasicMaterial({
    color: palette.gridMajor,
    transparent: true,
    opacity: 0.65,
  });
  gridGroup.add(new THREE.LineSegments(majorGridGeo, majorGridMat));
  rootGroup.add(gridGroup);

  // Build tiled 2:1 glyph matrix strictly aligned to 600 / 1200 cell columns
  const tiles: TileRecord[] = [];
  const frameGeoCache = new Map<number, THREE.BufferGeometry>();

  const getFrameGeo = (cells: number): THREE.BufferGeometry => {
    let fg = frameGeoCache.get(cells);
    if (!fg) {
      fg = buildCellFrameGeometry(cells * CELL_W - 0.04, CELL_H - 0.08, cells);
      frameGeoCache.set(cells, fg);
    }
    return fg;
  };

  let idx1 = 0;
  let idx2 = 0;
  let idx3 = 0;

  // Deterministic pseudo-random selector so layout looks curated and balanced
  let seed = 79021;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let row = 0; row < GRID_ROWS; row++) {
    let col = 0;
    const y = startY - row * CELL_H;

    while (col < GRID_COLS) {
      const rem = GRID_COLS - col;
      const r = nextRand();
      let picked: MatrixGlyph;

      if (rem >= 3 && byCells3.length > 0 && r < 0.07) {
        picked = byCells3[idx3++ % byCells3.length];
      } else if (rem >= 2 && byCells2.length > 0 && (r < 0.62 || byCells1.length === 0)) {
        picked = byCells2[idx2++ % byCells2.length];
      } else {
        picked = byCells1[idx1++ % byCells1.length];
      }

      const cells = Math.min(picked.cells, rem);
      const tileW = cells * CELL_W;
      const x = startX + col * CELL_W + tileW * 0.5;
      col += cells;

      const cached = geoCache.get(`${picked.category}:${picked.ch}`);
      if (!cached) continue;

      const group = new THREE.Group();
      group.position.set(x, y, 0);

      const outlineMat = new THREE.LineBasicMaterial({
        color: palette.outlineBase.clone(),
        transparent: true,
        opacity: 0.46,
      });
      const outlineLines = new THREE.LineSegments(cached.lineGeo, outlineMat);
      outlineLines.position.z = 0.015;
      group.add(outlineLines);

      const fillMat = new THREE.MeshBasicMaterial({
        color: palette.fillBase.clone(),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const fillMesh = new THREE.Mesh(cached.fillGeo, fillMat);
      group.add(fillMesh);

      const frameMat = new THREE.LineBasicMaterial({
        color: palette.outlineAccent.clone(),
        transparent: true,
        opacity: 0,
      });
      const frameLines = new THREE.LineSegments(getFrameGeo(cells), frameMat);
      frameLines.position.z = -0.01;
      group.add(frameLines);

      rootGroup.add(group);
      tiles.push({
        glyph: picked,
        group,
        outlineMat,
        fillMat,
        frameMat,
        baseX: x,
        baseY: y,
        widthUnits: tileW,
        heightUnits: CELL_H,
        phase: (row * 0.55 + col * 0.25) % (Math.PI * 2),
        currentZ: 0,
        currentGlow: 0,
        currentRotX: 0,
        currentRotY: 0,
      });
    }
  }

  let activeFilter: MatrixFilter = 'all';
  let italicEnabled = false;
  let currentShear = 0;
  let isVisible = true;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pointerWorld = new THREE.Vector3(999, 999, 0);
  const pointerNDC = new THREE.Vector2(999, 999);
  const raycaster = new THREE.Raycaster();
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let pointerInside = false;
  let hoveredTile: TileRecord | null = null;

  const updatePointer = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    raycaster.ray.intersectPlane(planeZ, pointerWorld);
    pointerInside = true;
  };

  const onPointerMove = (e: PointerEvent) => {
    updatePointer(e.clientX, e.clientY);
  };

  const onPointerLeave = () => {
    pointerInside = false;
    pointerWorld.set(999, 999, 0);
    if (hoveredTile) {
      hoveredTile = null;
      callbacks.onHover(null);
    }
  };

  const onClick = () => {
    if (hoveredTile) {
      callbacks.onSelect(hoveredTile.glyph);
    }
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onClick);

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    // Keep grid nicely scaled across ultrawide, 1280x800, and mobile
    const targetDist = w < 720 ? 15.8 : w > 1600 ? 12.6 : 13.6;
    camera.position.z = targetDist;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };

  const ro = new ResizeObserver(resize);
  if (canvas.parentElement) ro.observe(canvas.parentElement);
  resize();

  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.02 },
  );
  io.observe(canvas);

  const shearMatrix = new THREE.Matrix4();
  const tempColor = new THREE.Color();
  const clock = new THREE.Clock();
  let rafId = 0;

  const getCategoryHighlight = (cat: GlyphCategory): THREE.Color => {
    if (cat === 'punct') return palette.outlineCyan;
    if (cat === 'ligature' || cat === 'nf') return palette.outlineAmber;
    return palette.outlineAccent;
  };

  const animate = () => {
    rafId = requestAnimationFrame(animate);
    if (!isVisible) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // Smooth 10° italic shear transition across the entire matrix
    const targetShear = italicEnabled ? ITALIC_SHEAR_TAN : 0;
    currentShear += (targetShear - currentShear) * Math.min(1, dt * 9);
    shearMatrix.identity();
    shearMatrix.elements[4] = currentShear; // x' = x + shear * y

    // Subtle camera parallax toward pointer
    if (!reducedMotion) {
      const targetCamX = pointerInside ? 0.35 + pointerNDC.x * 0.45 : 0.35 + Math.sin(t * 0.25) * 0.2;
      const targetCamY = pointerInside ? -0.1 + pointerNDC.y * 0.28 : -0.1 + Math.cos(t * 0.2) * 0.12;
      camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 3);
      camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 3);
      camera.lookAt(0.2, -0.05, 0);
    }

    // Account for horizontal shear when hit-testing tiles
    const localPointerX = pointerWorld.x - currentShear * pointerWorld.y;
    const localPointerY = pointerWorld.y;

    let closest: TileRecord | null = null;
    let closestDist = Infinity;

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const dx = tile.baseX - localPointerX;
      const dy = tile.baseY - localPointerY;
      const dist = Math.hypot(dx, dy);

      const isMatch = matchesFilter(tile.glyph.category, activeFilter);
      const radius = 2.65;
      const proximity = pointerInside && dist < radius ? Math.pow(1 - dist / radius, 1.8) : 0;

      if (
        pointerInside &&
        Math.abs(dx) <= tile.widthUnits * 0.52 &&
        Math.abs(dy) <= tile.heightUnits * 0.5 &&
        dist < closestDist
      ) {
        closest = tile;
        closestDist = dist;
      }

      // Gentle ambient wave on the right side so the hero feels alive even before mouse entry
      const ambientWave =
        reducedMotion
          ? 0
          : Math.max(0, Math.sin(t * 1.15 - tile.baseX * 0.42 + tile.baseY * 0.32)) * 0.14;

      const isDirectHover = tile === closest;
      const targetZ =
        (reducedMotion ? 0 : ambientWave) +
        proximity * 0.85 +
        (isDirectHover ? 0.28 : 0) +
        (activeFilter !== 'all' && isMatch ? 0.22 : 0);

      const targetGlow = Math.min(1, proximity * 1.15 + (isDirectHover ? 0.5 : 0));
      const targetRotY = reducedMotion ? 0 : -dx * proximity * 0.16;
      const targetRotX = reducedMotion ? 0 : dy * proximity * 0.16;

      const lerpK = Math.min(1, dt * 10);
      tile.currentZ += (targetZ - tile.currentZ) * lerpK;
      tile.currentGlow += (targetGlow - tile.currentGlow) * lerpK;
      tile.currentRotX += (targetRotX - tile.currentRotX) * lerpK;
      tile.currentRotY += (targetRotY - tile.currentRotY) * lerpK;

      // Position & shear each tile cleanly around its own cell center
      tile.group.position.set(tile.baseX + currentShear * tile.baseY, tile.baseY, tile.currentZ);
      tile.group.rotation.set(tile.currentRotX, tile.currentRotY, 0);

      // Apply local italic shear to glyph child outlines & fill
      const glyphOutline = tile.group.children[0];
      const glyphFill = tile.group.children[1];
      if (glyphOutline && glyphFill) {
        glyphOutline.matrixAutoUpdate = false;
        glyphOutline.matrix.copy(shearMatrix);
        glyphOutline.matrix.elements[14] = 0.015;
        glyphFill.matrixAutoUpdate = false;
        glyphFill.matrix.copy(shearMatrix);
      }

      // Color & opacity
      const catColor = getCategoryHighlight(tile.glyph.category);
      const filterDim = activeFilter === 'all' ? 1 : isMatch ? 1 : 0.16;
      const filterTint = activeFilter !== 'all' && isMatch ? 0.65 : 0;

      tempColor.copy(palette.outlineBase).lerp(catColor, Math.min(1, tile.currentGlow + filterTint));
      tile.outlineMat.color.copy(tempColor);
      tile.outlineMat.opacity = (0.34 + tile.currentGlow * 0.66 + (filterTint > 0 ? 0.35 : 0)) * filterDim;

      tile.fillMat.color.copy(isDirectHover ? palette.fillAccent : palette.fillBase);
      tile.fillMat.opacity = Math.max(0, tile.currentGlow - 0.18) * (isDirectHover ? 0.88 : 0.42) * filterDim;

      tile.frameMat.color.copy(catColor);
      tile.frameMat.opacity = (isDirectHover ? 0.85 : tile.currentGlow * 0.32) * filterDim;
    }

    if (closest !== hoveredTile) {
      hoveredTile = closest;
      callbacks.onHover(closest ? closest.glyph : null);
    }

    renderer.render(scene, camera);
  };

  animate();

  return {
    setTheme(theme) {
      palette = theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
      scene.background = new THREE.Color(palette.bg);
      minorGridMat.color.copy(palette.gridMinor);
      majorGridMat.color.copy(palette.gridMajor);
    },
    setFilter(filter) {
      activeFilter = filter;
    },
    setItalic(enabled) {
      italicEnabled = enabled;
    },
    setShowGrid(enabled) {
      gridGroup.visible = enabled;
    },
    dispose() {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      renderer.dispose();
    },
  };
}
