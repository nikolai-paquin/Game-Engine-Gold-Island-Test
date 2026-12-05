// Where things gather. Plants and stones do not lie evenly: pampas grass stands in drifts, stones lie in banks, kelp
// grows in forests and a reef is one place and not everywhere. Each field here is a slow noise cut so that a chosen
// share of the land is inside it, 1 well inside and 0 outside, and both the planting (flora.ts) and the rock
// (rock.ts) read the same ones, so that a reef's rock and its weed fall together.
//
// None of the tools has this: Foliage's grounds scatter each plant evenly or by its own `clump`, with no field shared
// between kinds or with Crag's rock (see MISSING-V2.md).
import { createNoise, fbm } from '@terrain/core';
import { EXTENT } from './map';

const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A field that holds about `share` of the land, in patches about `size` metres across, with an edge `soft` wide (as a share of the noise's spread). */
function field(seed: number, size: number, share: number, soft = 0.07) {
  const noise = createNoise(seed), at = (x: number, z: number) => fbm(noise, x / size, z / size, 2, 0.5), r = rng(seed), tried: number[] = [];
  for (let i = 0; i < 5000; i++) tried.push(at((r() - 0.5) * EXTENT, (r() - 0.5) * EXTENT));
  tried.sort((a, b) => a - b);
  const cut = tried[Math.floor(tried.length * (1 - share))], wide = (tried[Math.floor(tried.length * 0.95)] - tried[Math.floor(tried.length * 0.05)]) * soft;
  return (x: number, z: number) => { const t = Math.min(1, Math.max(0, (at(x, z) - cut) / wide)); return t * t * (3 - 2 * t); };
}

export const FIELDS = {
  /** Banks of stone on the beaches. */ stones: field(95, 42, 0.4),
  /** Drifts of pampas grass. */ pampas: field(96, 30, 0.3),
  /** Carpets of dwarf bamboo. */ sasa: field(97, 34, 0.3),
  /** Patches of fern and low cover. */ fern: field(101, 16, 0.4),
  /** The rocky reefs of the sea floor. */ reef: field(98, 85, 0.5, 0.1),
  /** Kelp forest. */ kelp: field(99, 70, 0.52, 0.1),
  /** Seagrass meadow. */ meadow: field(100, 60, 0.45, 0.1),
  /** Where the cliffs are massive crag, and where they are layered ash (elsewhere: columns). */ crag: field(102, 110, 0.36, 0.04), ash: field(103, 110, 0.3, 0.04),
  /** Along the low shores: where rock platforms lie, and where ledges and boulders do. */ platform: field(104, 55, 0.45), ledges: field(105, 45, 0.5),
};
