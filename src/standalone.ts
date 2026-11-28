/**
 * The whole editor in one file, with Vue and Three.js inside it, for pages that have no bundler.
 *
 *   <script type="module" src="node_modules/buildcanvas/dist/standalone.js"></script>
 *   <build-canvas style="height: 640px"></build-canvas>
 *
 * Anything that builds your pages should use `buildcanvas/element` instead, so Vue and Three.js are not shipped twice.
 */
export * from './element';
/** The Three.js inside this file, for writing component packs that return geometry the editor can use. */
export * as THREE from 'three';
