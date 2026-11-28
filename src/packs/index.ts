import { getPacks, registerPack } from '../core/registry';
import { arch } from './arch';
import { elec } from './elec';
import { land } from './land';
import { leisure } from './leisure';
import { mech } from './mech';
import { oil } from './oil';
import { plumb } from './plumb';
import { struct } from './struct';

export { arch, elec, land, leisure, plumb, struct, mech, oil };
export const builtinPacks = [arch, struct, mech, elec, plumb, leisure, land, oil];

/** Register the built-in packs. Safe to call more than once. */
export function registerBuiltinPacks() {
  const have = new Set(getPacks().map((p) => p.id));
  for (const p of builtinPacks) if (!have.has(p.id)) registerPack(p);
}
