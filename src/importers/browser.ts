import type { ImportInput } from './types';

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', dxf: 'application/dxf', json: 'application/json' };

/**
 * The file extension wins over the browser's guess. Chrome on Linux reports .dxf as image/vnd.dxf,
 * which would send a CAD file to the picture decoder. createImageBitmap sniffs the real bytes anyway.
 */
export function mimeOf(name: string, type: string) {
  return MIME[name.split('.').pop()?.toLowerCase() ?? ''] || type || 'application/octet-stream';
}

/**
 * Read a file the user chose. Pictures are decoded in the browser, shrunk to keep memory sensible,
 * and also kept as a data URL for the tracing underlay. Nothing leaves the page.
 */
export async function readImportInput(file: File | Blob, name: string, maxDim = 2000): Promise<ImportInput> {
  const bytes = await file.arrayBuffer();
  const mime = mimeOf(name, file.type);
  const input: ImportInput = { name, mime, bytes };
  if (!mime.startsWith('image/')) return input;
  const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
  const f = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * f));
  const h = Math.max(1, Math.round(bmp.height * f));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot read picture pixels.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  input.raster = { width: w, height: h, data: ctx.getImageData(0, 0, w, h).data };
  input.originalSize = { width: bmp.width, height: bmp.height };
  input.dataUrl = canvas.toDataURL(bytes.byteLength > 600_000 ? 'image/jpeg' : 'image/png', 0.85);
  bmp.close();
  return input;
}
