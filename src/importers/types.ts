import type { Entity, Underlay, Vec2 } from '../core/types';

/** Decoded pixels, RGBA, as ImageData would hold them. */
export interface RasterImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface ImportInput {
  name: string;
  mime: string;
  bytes: ArrayBuffer;
  /** Present for images, decoded by the host before a provider runs. */
  raster?: RasterImage;
  /** Present for images: a data URL of the picture, used as the tracing underlay. */
  dataUrl?: string;
  /** Size of the original picture when it was shrunk for decoding. */
  originalSize?: { width: number; height: number };
}

export interface ImportOptions {
  /** Real-world width of the whole picture, in metres. Images only. */
  imageWidthM: number;
  /** Wall thickness in metres. 0 means measure it from the drawing. */
  wallThickness: number;
  wallHeight: number;
  /** Turn gaps in walls into doors and windows. */
  detectOpenings: boolean;
  /** Add a floor slab over the outline of the walls. */
  addFloor: boolean;
  /** 0 to 1. Higher picks up fainter and shorter lines. Images only. */
  sensitivity: number;
}

export const defaultImportOptions: ImportOptions = {
  imageWidthM: 12,
  wallThickness: 0,
  wallHeight: 2.8,
  detectOpenings: true,
  addFloor: true,
  sensitivity: 0.5,
};

/** An entity proposed by an import. Hosted entities point at another draft entity through parentId. */
export type DraftEntity = Partial<Entity> & { type: string; id: string };

export interface ImportDraft {
  source: string;
  provider: string;
  entities: DraftEntity[];
  /** Picture to show behind the plan so the result can be checked against the original. */
  underlay?: Underlay;
  stats: { walls: number; doors: number; windows: number; slabs: number };
  warnings: string[];
  notes: string[];
}

/**
 * A way of turning a drawing into entities. The built-in ones run locally. Register your own to call
 * a vision model or a CAD service: it receives the file and must return a draft, and the editor
 * shows that draft for review before anything is added to the scene.
 */
export interface DrawingImportProvider {
  id: string;
  label: string;
  accepts(file: { name: string; mime: string }): boolean;
  run(input: ImportInput, opts: ImportOptions): Promise<ImportDraft> | ImportDraft;
}

export type Seg = { a: Vec2; b: Vec2; /** Thickness in metres, when the drawing shows it. */ t?: number };
