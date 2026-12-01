export type Segment =
  | ['M', number, number]
  | ['L', number, number]
  | ['Q', number, number, number, number]
  | ['C', number, number, number, number, number, number]
  | ['Z'];

export type GlyphCategory = 'latin' | 'cjk' | 'punct' | 'bopomofo' | 'nf' | 'ligature';

export interface GlyphOutline {
  glyphName: string;
  width: number;
  lsb: number;
  cells: number;
  bbox: [number, number, number, number];
  contours: Segment[][];
  stats: {
    contours: number;
    onCurve: number;
    offCurve: number;
  };
}

export interface MatrixGlyph extends GlyphOutline {
  ch: string;
  codepoint: string;
  category: GlyphCategory;
  label: string;
}

export interface AnatomyItem {
  id: string;
  ch: string;
  codepoint: string;
  category: GlyphCategory;
  title: string;
  note: string;
  variants: Record<string, GlyphOutline>;
}

export interface FontMetrics {
  upm: number;
  ascender: number;
  descender: number;
  xHeight: number;
  capHeight: number;
  latinWidth: number;
  cjkWidth: number;
  italicAngle: number;
  totalGlyphs: number;
}

export interface ExtractedFontData {
  metrics: FontMetrics;
  matrixGlyphs: MatrixGlyph[];
  anatomy: AnatomyItem[];
}
