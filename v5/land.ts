// The land: the map's heights and zones made into the Terrain tool's own data (TerrainData), with the tool's own
// passes wherever one exists (slope, the forms of sand, the far colour and the fine lighting), so that the tool's
// renderer draws it: its levels of detail, ground packs, sea, surf and shadow.
//
// What is done here and not by the tool: the heights (the tool's form is noise and takes no map) and the shares of
// each kind of ground (the tool's are by slope and height alone; a map's zones need their own). See MISSING.md.
import { createNoise, createRandom, defaults, fbm, formsOf, colourMap, normalMap, normalise, slopeOf, variantsOf, GROUND, type Recipe, type TerrainData } from '@terrain/core';
import { CELL, EXTENT, SEA, SIZE, type IslandMap } from './map';

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The ground pack each of the tool's kinds of ground is drawn with here (GROUND's order: rock, scree, soil, grass,
 * sand, snow, mud, ice). Soil is the forest's floor; grass is the gold grass; sand is black by its colour. */
export const PACKS = ['basalt', 'scree', 'forest-floor', 'straw', 'sand', 'snow', 'mud', 'ice'] as const;

export function islandRecipe(): Recipe {
  const base = defaults('island') as unknown as Record<string, Record<string, unknown>> & Record<string, unknown>;
  return normalise({
    ...base, id: 'gold-island', name: 'Gold island', seed: 7, extent: EXTENT,
    form: { ...base.form, shape: 'open' },
    erosion: { ...base.erosion, rivers: 0, wind: 250 },
    water: { ...base.water, seaLevel: SEA, sea: '#1d4a55', coast: 0 },
    surface: { ...base.surface, stone: 'basalt', turf: 'straw', earth: 'soil', rock: '#3b3836', scree: '#6a5544', soil: '#9a6a22', grass: '#b0903c', sand: '#262527', rockSlope: 40, snowLine: 5000, grassLine: 5000 },
    features: { ...base.features, rocks: 0, outcrops: 0, cliffs: 0, caves: 0, overhangs: 0, arches: 0 },
  });
}

export interface Land { data: TerrainData; recipe: Recipe; colour: Uint8Array; normal: Uint8Array }

export function buildLand(map: IslandMap): Land {
  const recipe = islandRecipe(), size = SIZE, cells = size * size, height = map.height;
  const random = createRandom(recipe.seed).fork('island');
  const slope = slopeOf(height, size, EXTENT);
  const filled = new Float32Array(cells), receiver = new Int32Array(cells).fill(-1), flow = new Float32Array(cells).fill(1);
  let sea = 0, min = Infinity, max = -Infinity;
  for (let c = 0; c < cells; c++) { const h = height[c]; filled[c] = Math.max(h, SEA); if (h <= SEA) sea++; if (h < min) min = h; if (h > max) max = h; }
  const zeros = () => new Float32Array(cells), channel = new Uint8Array(cells);

  // The shares of each kind of ground, from the map's zones.
  const G = GROUND.length, ROCK = 0, SCREE = 1, SOIL = 2, GRASS = 3, SAND = 4;
  const materials = new Uint8Array(cells * G), edge = createNoise(71), patch = createNoise(72);
  for (let z = 0, c = 0; z < size; z++) for (let x = 0; x < size; x++, c++) {
    const px = x * CELL, pz = z * CELL, above = height[c] - SEA, s = slope[c];
    const j = fbm(edge, px / 26, pz / 26, 3, 0.55), p = fbm(patch, px / 11, pz / 11, 3, 0.5);
    const k = map.cliff[c];
    const rock = Math.max(smooth(36, 46, s + j * 5), map.bar[c] * smooth(0.2, 0.9, above) * 0.5, above < 0 ? k * 0.8 : 0);
    const scree = Math.max(map.hill[c] * smooth(20, 34, s + j * 6) * 0.8, map.hill[c] * smooth(0.25, 0.6, p) * 0.5, k * smooth(22, 36, s) * 0.6, map.mount[c] * smooth(22, 36, s + j * 6) * 0.8);
    const sand = Math.max(1 - smooth(1.7 + 0.6 * map.beach[c], 3.0 + 0.8 * map.beach[c], above + j * 0.7), map.bar[c], map.lake[c]);
    const litter = (1 - map.lake[c]) * Math.max(map.forest[c], map.isle[c] * 0.55) * (0.8 + 0.2 * smooth(-0.3, 0.2, p)) + map.orchard[c] * 0.25 * smooth(0.0, 0.5, p);
    let left = 1;
    const o = c * G, take = (i: number, w: number) => { const v = Math.min(1, Math.max(0, w)) * left; materials[o + i] = Math.round(v * 255); left -= v; };
    take(ROCK, rock); take(SAND, sand); take(SCREE, scree); take(SOIL, litter);
    materials[o + GRASS] = Math.round(left * 255);
  }

  const forms = formsOf(recipe, random.fork('forms'), height, slope, size, { flow, filled, channel });
  const data: TerrainData = {
    size, extent: EXTENT, height, filled, spill: filled, receiver, flow, slope, loose: zeros(), ice: zeros(), dune: zeros(), karst: zeros(), pool: zeros(), lava: zeros(),
    flows: [], glaciers: [], channel, rivers: [], falls: [], basins: [], materials, ground: GROUND, packs: PACKS, forms, variants: variantsOf(recipe),
    seaLevel: SEA, bounds: { min, max }, stats: { cells, sea, lake: 0 },
  };
  const colour = colourMap(data, recipe), normal = normalMap(data);
  // The far colour is one tone a kind: here it is varied from place to place and by zone, so that a hill is redder
  // and drier than the plain, the orchard a little greener, and no field is one flat gold.
  const tone = createNoise(73), tone2 = createNoise(74);
  for (let z = 0, c = 0; z < size; z++) for (let x = 0; x < size; x++, c++) {
    if (height[c] <= SEA) continue;
    const px = x * CELL, pz = z * CELL, o = c * 4, n = fbm(tone, px / 48, pz / 48, 3, 0.5), m = fbm(tone2, px / 9, pz / 9, 2, 0.5);
    const grass = materials[c * G + GRASS] / 255, hill = map.hill[c] * grass, orch = map.orchard[c] * grass;
    const light = 1 + 0.16 * n + 0.07 * m;
    const r = 1 + 0.07 * hill - 0.04 * orch, g = 1 - 0.1 * hill - 0.01 * orch, b = 1 - 0.2 * hill + 0.1 * n * grass;
    colour[o] = Math.min(255, colour[o] * light * r); colour[o + 1] = Math.min(255, colour[o + 1] * light * g); colour[o + 2] = Math.min(255, colour[o + 2] * light * b);
  }
  return { data, recipe, colour, normal };
}
