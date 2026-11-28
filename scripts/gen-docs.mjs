// Writes docs/reference/components/*.md from the live pack registry, so the reference cannot drift from the code.
//
//   npm run build && node scripts/gen-docs.mjs
//
// It reads dist/headless.js, which runs in plain Node (no DOM, no WebGL).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { builtinPacks, createStore } = await import(join(root, 'dist', 'headless.js'));
const out = join(root, 'docs', 'reference', 'components');
mkdirSync(out, { recursive: true });

const KIND = {
  point: 'Point: dropped or clicked onto the plan, has a position and a rotation',
  linear: 'Linear: drawn between two plan points',
  polygon: 'Polygon: drawn as an outline of three or more plan points',
  hosted: 'Hosted: sits in a wall and follows it',
};

const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const num = (v) => (typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : String(v));

function rangeOf(p) {
  if (p.type === 'select') return (p.options ?? []).map((o) => `\`${o.value}\``).join(', ');
  if (p.type === 'bool') return 'true or false';
  if (p.type === 'color') return 'colour';
  if (p.type === 'text') return 'text';
  const lo = p.min !== undefined ? num(p.min) : '';
  const hi = p.max !== undefined ? num(p.max) : '';
  return lo !== '' || hi !== '' ? `${lo} to ${hi}${p.unit ? ' ' + p.unit : ''}` : p.unit ?? '';
}

/** The named parts of a component at its default settings, found by building it once. These are the names `style.parts` takes. */
function partNames(def) {
  try {
    const store = createStore();
    const spec = { type: def.type };
    if (def.kind === 'linear') spec.points = [[0, 0], [4, 0]];
    if (def.kind === 'polygon') spec.points = [[0, 0], [4, 0], [4, 3], [0, 3]];
    if (def.kind === 'hosted') spec.parentId = store.add({ type: 'arch.wall', points: [[0, 0], [6, 0]] }).id;
    const e = store.add(spec);
    const built = def.build(store.ctxFor(e));
    return [...new Set(built.parts.filter((p) => (p.geometry.getAttribute('position')?.count ?? 0) > 0).map((p) => p.name))];
  } catch {
    return [];
  }
}

function paramTable(def) {
  const rows = def.params.map((p) => {
    const d = def.defaults[p.key];
    const shown = typeof d === 'string' && p.type === 'select' ? `\`${d}\`` : d === undefined ? '' : `\`${num(d)}\``;
    return `| \`${p.key}\` | ${esc(p.label)} | ${rangeOf(p)} | ${shown} | ${esc(p.hint ?? '')} |`;
  });
  return ['| Key | Label | Values | Default | Note |', '| --- | --- | --- | --- | --- |', ...rows].join('\n');
}

const index = [
  '# Component reference',
  '',
  'Generated from the built-in packs by `scripts/gen-docs.mjs`. Every component is a type id (`pack.name`) with parameters. Put the type id in an entity\'s `type` and the parameter keys in its `params` (see [the scene format](../../guides/scene-format.md)).',
  '',
  '| Pack | Id | Components | Templates |',
  '| --- | --- | ---: | ---: |',
];

let total = 0;
for (const pack of builtinPacks) {
  total += pack.components.length;
  index.push(`| [${pack.label}](./${pack.id}.md) | \`${pack.id}\` | ${pack.components.length} | ${pack.templates?.length ?? 0} |`);

  const md = [`# ${pack.label} (\`${pack.id}\`)`, '', `${pack.components.length} components, ${pack.templates?.length ?? 0} templates. [All packs](./README.md)`, ''];
  const cats = new Map();
  for (const c of pack.components) cats.set(c.category, [...(cats.get(c.category) ?? []), c]);
  md.push('| Type | Name | Kind | Category |', '| --- | --- | --- | --- |');
  for (const c of pack.components) md.push(`| [\`${c.type}\`](#${c.type.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}) | ${esc(c.label)} | ${c.kind}${c.zone === 'subsurface' ? ', subsurface' : ''} | ${esc(c.category)} |`);
  if (pack.templates?.length) {
    md.push('', '## Templates', '', 'One drop that creates several linked components.', '', '| Id | Name | Category | Footprint |', '| --- | --- | --- | --- |');
    for (const t of pack.templates) md.push(`| \`${t.id}\` | ${esc(t.label)} | ${esc(t.category)} | ${t.size[0]} by ${t.size[1]} m |`);
  }
  for (const [cat, list] of cats) {
    md.push('', `## ${cat}`);
    for (const c of list) {
      md.push('', `<a id="${c.type.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}"></a>`, `### ${c.type}`, '', `**${c.label}.** ${KIND[c.kind]}.${c.zone === 'subsurface' ? ' Lives underground: shown by the Subsurface and All settings of the 3D view, and by the Well section pane.' : ''}${c.sections?.length ? ` Section views: ${c.sections.map((s) => s.label).join(', ')}.` : ''}`);
      if (c.kind === 'linear') md.push('', 'Needs `points`: two plan points in metres.');
      if (c.kind === 'polygon') md.push('', 'Needs `points`: three or more plan points in metres.');
      if (c.kind === 'hosted') md.push('', 'Needs `parentId`: the id of the wall that carries it, and `params.offset`, the distance along that wall.');
      md.push('', c.params.length ? paramTable(c) : 'No parameters.');
      if (c.calc) md.push('', 'Shows computed values (read only) in the inspector.');
      const parts = partNames(c);
      if (parts.length) md.push('', `Parts, for colouring one at a time: ${parts.map((n) => '`' + n + '`').join(', ')}. Some options add or remove parts.`);
    }
  }
  writeFileSync(join(out, `${pack.id}.md`), md.join('\n') + '\n');
}
index.push('', `${total} components in ${builtinPacks.length} packs.`, '', 'Want to add your own? See [custom packs](../../guides/custom-packs.md).');
writeFileSync(join(out, 'README.md'), index.join('\n') + '\n');
console.log(`Wrote ${builtinPacks.length + 1} files to ${out}`);
