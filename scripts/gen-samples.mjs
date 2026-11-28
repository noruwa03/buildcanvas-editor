// Writes samples/<id>.json for the start scenes worth shipping as plain JSON, so a page can load one with
// <build-canvas src="/scenes/<id>.json"> without bundling the code that builds it.
//
//   npm run build && node scripts/gen-samples.mjs
//
// It reads dist/headless.js, which runs in plain Node (no DOM, no WebGL). A test (test/starters.test.ts) fails when a sample
// no longer matches the code that builds it, so run this again after changing a start scene.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { buildStarter } = await import(join(root, 'dist', 'headless.js'));
const out = join(root, 'samples');
mkdirSync(out, { recursive: true });

const IDS = ['benin-modern-house'];
for (const id of IDS) {
  const doc = buildStarter(id);
  if (!doc) throw new Error(`There is no start scene called ${id}`);
  const file = join(out, `${id}.json`);
  // Compact on purpose: it is fetched by pages. Open it in an editor and format it if you want to read it.
  writeFileSync(file, JSON.stringify(doc) + '\n');
  console.log(`samples/${id}.json  ${doc.entities.length} components, ${doc.levels?.length ?? 1} levels`);
}
