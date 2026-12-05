// The Foliage tool's plants, read from its own folder: every recipe by id, grown on demand.
import { grow, normalise, type PlantGeometry, type Recipe } from '@foliage/core';
import '@foliage/three/extras'; // (the add-on kinds: rock, log, litter…)

const files = import.meta.glob('@foliage/plants/*/*/recipe.json', { eager: true, import: 'default' }) as Record<string, Record<string, unknown>>;
export const RECIPES: Record<string, Record<string, unknown>> = {};
for (const r of Object.values(files)) RECIPES[r.id as string] = r;

type Patch = Record<string, unknown>;
const merge = (a: Patch, b: Patch): Patch => { const out: Patch = { ...a }; for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) && typeof a[k] === 'object' ? merge(a[k] as Patch, v as Patch) : v; return out; };

/** A plant's recipe by id, with changes laid over it (a season, a detail, a colour). */
export function recipeOf(id: string, changes: Patch = {}): Recipe {
  const base = RECIPES[id];
  if (!base) throw new Error(`Foliage has no plant called ${id}`);
  return normalise(merge(base, changes));
}

export interface Grown { recipe: Recipe; geometry: PlantGeometry; triangles: number; height: number; reach: number }
export function growPlant(id: string, changes: Patch = {}): Grown {
  const recipe = recipeOf(id, changes), geometry = grow(recipe);
  let triangles = 0;
  for (const part of Object.values(geometry.parts)) if (part) triangles += part.indices.length / 3;
  const b = geometry.bounds;
  return { recipe, geometry, triangles, height: b.max[1] - b.min[1], reach: Math.max(Math.abs(b.min[0]), Math.abs(b.max[0]), Math.abs(b.min[2]), Math.abs(b.max[2])) };
}
