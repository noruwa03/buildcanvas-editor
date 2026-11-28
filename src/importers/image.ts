import { defaultImportOptions, type DrawingImportProvider, type ImportDraft, type ImportInput, type ImportOptions, type RasterImage, type Seg } from './types';
import { cleanSegments, segmentsToDraft } from './vectorize';

/** Shrink a picture so the scan stays fast, averaging pixels. Returns luma, 0 (black) to 255 (white). */
export function toLuma(img: RasterImage, maxDim = 1000) {
  const f = Math.min(1, maxDim / Math.max(img.width, img.height));
  const tw = Math.max(1, Math.round(img.width * f));
  const th = Math.max(1, Math.round(img.height * f));
  const out = new Float32Array(tw * th);
  const sx = img.width / tw;
  const sy = img.height / th;
  for (let y = 0; y < th; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < tw; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let sum = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * img.width + xx) * 4;
          const a = img.data[i + 3]! / 255;
          sum += (0.299 * img.data[i]! + 0.587 * img.data[i + 1]! + 0.114 * img.data[i + 2]!) * a + 255 * (1 - a);
          n++;
        }
      }
      out[y * tw + x] = sum / n;
    }
  }
  return { luma: out, w: tw, h: th, scale: f };
}

/** Otsu's threshold: the grey level that best separates ink from paper. */
export function otsu(luma: Float32Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of luma) hist[Math.min(255, Math.max(0, Math.round(v)))]!++;
  const total = luma.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i]!;
  let wB = 0;
  let sB = 0;
  let best = 0;
  let thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sB += t * hist[t]!;
    const mB = sB / wB;
    const mF = (sum - sB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  return thr;
}

export interface Bar {
  /** Along-axis extent and cross-axis extent, in pixels, inclusive. */
  a0: number;
  a1: number;
  c0: number;
  c1: number;
}

/**
 * Find horizontal bars: stacks of ink runs whose ends line up from row to row. A thick wall is one bar,
 * a thin line is a bar one or two pixels deep. Pass the transposed ink to find vertical bars.
 */
export function findBars(ink: Uint8Array, w: number, h: number, minLen: number, maxThick: number, endTol: number): Bar[] {
  const done: Bar[] = [];
  let open: (Bar & { last: number })[] = [];
  for (let y = 0; y < h; y++) {
    const next: (Bar & { last: number })[] = [];
    let x = 0;
    while (x < w) {
      if (!ink[y * w + x]) {
        x++;
        continue;
      }
      let e = x;
      while (e + 1 < w && ink[y * w + e + 1]) e++;
      if (e - x + 1 >= minLen) {
        const hit = open.find((b) => Math.abs(b.a0 - x) <= endTol && Math.abs(b.a1 - e) <= endTol);
        if (hit) {
          hit.a0 = Math.min(hit.a0, x);
          hit.a1 = Math.max(hit.a1, e);
          hit.c1 = y;
          hit.last = y;
          open = open.filter((b) => b !== hit);
          next.push(hit);
        } else next.push({ a0: x, a1: e, c0: y, c1: y, last: y });
      }
      x = e + 1;
    }
    for (const b of open) done.push(b);
    open = next;
  }
  for (const b of open) done.push(b);
  return done.filter((b) => b.c1 - b.c0 + 1 <= maxThick && b.c1 - b.c0 + 1 <= (b.a1 - b.a0 + 1) * 0.5);
}

export interface RasterResult {
  segs: Seg[];
  /** Bars found before cleanup, to judge how noisy the drawing was. */
  bars: number;
  width: number;
  height: number;
  inverted: boolean;
}

/** Line work in metres from a picture of a floor plan. Axis-aligned walls only. */
export function rasterToSegments(img: RasterImage, opts: Pick<ImportOptions, 'imageWidthM' | 'sensitivity'>): RasterResult {
  const { luma, w, h } = toLuma(img);
  const thr = Math.min(230, Math.max(30, otsu(luma) + (opts.sensitivity - 0.5) * 60));
  let dark = 0;
  for (const v of luma) if (v < thr) dark++;
  const inverted = dark / luma.length > 0.5;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = (inverted ? luma[i]! >= thr : luma[i]! < thr) ? 1 : 0;

  const minLen = Math.max(6, Math.round(w * (0.07 - 0.045 * opts.sensitivity)));
  const maxThick = Math.max(4, Math.round(w * 0.05));
  const endTol = Math.max(2, Math.round(w * 0.006));

  const inkT = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) inkT[x * h + y] = ink[y * w + x]!;
  const hb = findBars(ink, w, h, minLen, maxThick, endTol);
  const vb = findBars(inkT, h, w, minLen, maxThick, endTol);

  // Thin dimension lines and borders are dropped when the walls are clearly thicker.
  const longThick = [...hb, ...vb].filter((b) => b.a1 - b.a0 + 1 >= minLen * 2).map((b) => b.c1 - b.c0 + 1).sort((p, q) => p - q);
  const p75 = longThick.length ? longThick[Math.floor(longThick.length * 0.75)]! : 1;
  const minThick = Math.max(1, 0.4 * p75);

  const m = opts.imageWidthM / w;
  const segs: Seg[] = [];
  for (const b of hb) {
    const t = b.c1 - b.c0 + 1;
    if (t < minThick) continue;
    const yc = (b.c0 + b.c1 + 1) / 2;
    segs.push({ a: [b.a0 * m, yc * m], b: [(b.a1 + 1) * m, yc * m], t: t * m });
  }
  for (const b of vb) {
    const t = b.c1 - b.c0 + 1;
    if (t < minThick) continue;
    const xc = (b.c0 + b.c1 + 1) / 2;
    segs.push({ a: [xc * m, b.a0 * m], b: [xc * m, (b.a1 + 1) * m], t: t * m });
  }
  return { segs, bars: hb.length + vb.length, width: w, height: h, inverted };
}

export function rasterToDraft(input: ImportInput, opts: ImportOptions): ImportDraft {
  if (!input.raster) throw new Error('The picture has not been decoded yet.');
  const r = rasterToSegments(input.raster, opts);
  const { segs, bridges } = cleanSegments(r.segs, { detectOpenings: opts.detectOpenings });
  const d = segmentsToDraft(segs, bridges, opts);
  const warnings = [...d.warnings];
  if (!segs.length) warnings.push('No walls were found. Try a higher sensitivity, or a cleaner, higher-contrast picture.');
  const orig = input.originalSize ?? { width: input.raster.width, height: input.raster.height };
  return {
    source: input.name,
    provider: 'local-image',
    entities: d.entities,
    ...(input.dataUrl
      ? { underlay: { src: input.dataUrl, w: orig.width, h: orig.height, mPerPx: opts.imageWidthM / orig.width, x: 0, y: 0, opacity: 0.45, visible: true } }
      : {}),
    stats: d.stats,
    warnings,
    notes: [
      `Scale: the picture is taken to be ${opts.imageWidthM} m wide. Change it if the walls look too big or too small.`,
      'Only horizontal and vertical walls are detected here. Diagonal walls need a CAD file or an AI provider.',
      ...(r.inverted ? ['Light lines on a dark background were detected and inverted.'] : []),
      ...d.notes,
    ],
  };
}

export const localImageProvider: DrawingImportProvider = {
  id: 'local-image',
  label: 'Local image scan (no upload)',
  accepts: (f) => /^image\/(png|jpe?g|gif|webp|bmp)$/.test(f.mime) || /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name),
  run: (input, opts) => rasterToDraft(input, { ...defaultImportOptions, ...opts }),
};
