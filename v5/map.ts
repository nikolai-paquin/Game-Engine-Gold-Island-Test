// The island's map: the owner's drawing, traced as outlines (pixels of the drawing as it was shown, 1932 across), and
// turned into grids the land is built from: which zone each cell is, how far it is from the shore, how much its
// shore is cliff or wide beach, and how far inside a hill it is. One cell of the grid is about a metre.
//
// The Terrain tool takes no drawn map (see MISSING.md), so this is the part built here.
import { createNoise, fbm } from '@terrain/core';

export const EXTENT = 1000; // metres along each side of the land's square (the Terrain tool's least)
export const SIZE = 1025; // cells along each side
export const CELL = EXTENT / (SIZE - 1);
export const SEA = 20; // the sea's level, metres

const PX = 800 / 1932; // metres to a pixel of the drawing: the main island comes to about 580 m north to south
const MID: [number, number] = [870, 1065]; // the pixel that lies at the middle of the land
type Pt = [number, number];
const P = (flat: number[]): Pt[] => { const out: Pt[] = []; for (let i = 0; i < flat.length; i += 2) out.push([(flat[i] - MID[0]) * PX, (flat[i + 1] - MID[1]) * PX]); return out; };

/** How far the lake's middle lies below its wading margin, metres. */
export const LAKE_DEEP = 7.5;
export const ZONES = ['sea', 'plains', 'hill', 'forest', 'orchard', 'isle', 'bar', 'mount'] as const;
export type Zone = (typeof ZONES)[number];
export const ZONE_NAMES: Record<Zone, string> = { sea: 'Ocean', plains: 'Grass Plains', hill: 'Hill', forest: 'Gold Forest', orchard: 'Fruit Orchard', isle: 'Gold Isle', bar: 'Rock / Sand Bar', mount: 'Gold Mount' };
const Z = { sea: 0, plains: 1, hill: 2, forest: 3, orchard: 4, isle: 5, bar: 6, mount: 7 } as const;

// ---- added to the drawing (2026-11-30, at the owner's word): a lake, paths, and a mountain island ----
/** A small fresh-water lake in the middle of the plains (metres; its level is found from the ground round it). */
export const LAKE = { x: 40, z: -18, r: 50 };
// (its shape: three long ovals lying at different angles, melted into one another, the whole outline then pulled
// about by a slow noise, so that it has reaches, a point and a bay and no round anywhere; `r` above is only its reach.
// Each: middle x, z, half-length, half-width, the angle it lies at)
const BASINS: [number, number, number, number, number][] = [[40, -20, 34, 19, 0.35], [66, -34, 22, 11, -0.7], [20, 6, 20, 10, 1.05]];
/** The blue mountain: joined to the main island at its south-west point, and reaching out into the open water there. */
export const MOUNT = { x: -330, z: 250, r: 122 };
// (its outline is a circle pushed in and out by angle, so that it is no ruled round)
const rim = (a: number) => 1 + 0.07 * Math.sin(2 * a + 0.7) + 0.05 * Math.sin(5 * a + 2.1) + 0.03 * Math.sin(9 * a);
/** How far a place is from the mountain's middle, as if its outline were a circle of MOUNT.r. */
export const rho = (x: number, z: number) => { const dx = x - MOUNT.x, dz = z - MOUNT.z; return Math.hypot(dx, dz) / rim(Math.atan2(dz, dx)); };
const ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The mount's height above its shore at that distance from its middle: a rounded, wooded hill like the small
 * islands of Japan's inland sea, 36 m at its top, nowhere too steep to walk, with a level clearing on the summit. */
const peak = (p: number) => 2.5 * ramp(122, 112, p) + 34 * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (p - 9) / 101))), 0.85);
/** Where the mount's ground is broken rock (0 to 1): a band above its shore. */
const crags = (p: number) => 0.45 * ramp(117, 111, p) * ramp(99, 105, p);
/** The path up it: from the east shore (where the causeway lands) winding round and up at a grade a walker can
 * climb easily (1 in 8), going straight where the ground is gentle and round and round where it is steep. [x, z, height]. */
function mountPath(): number[][] {
  const out: number[][] = [], step = 0.05;
  let a = 0.05;
  for (let p = 119; p > 3; p -= step) {
    const rise = peak(p - step) - peak(p), run = Math.max(step, rise / 0.13);
    a += Math.sqrt(Math.max(0, run * run - step * step)) / p;
    out.push([MOUNT.x + p * rim(a) * Math.cos(a), MOUNT.z + p * rim(a) * Math.sin(a), peak(p)]);
  }
  return out;
}
/** Dirt paths over the main island (metres): from the west beach past the lake to the orchard; from the lake into
 * the forest; from the plains over the south hill to the causeway; from the lake up the north hill. */
const PATHS: Pt[][] = [
  [[-118, 8], [-90, 14], [-60, 20], [-30, 10], [-8, -10], [-4, -45], [20, -68], [55, -70], [90, -58], [125, -90], [150, -120], [176, -165]],
  [[90, -58], [98, -20], [92, 18], [105, 55], [140, 80], [185, 95], [230, 112], [262, 160], [265, 205]],
  [[-60, 20], [-72, 60], [-66, 100], [-58, 140], [-80, 175], [-120, 205], [-165, 232], [-200, 250]],
  [[20, -68], [12, -110], [18, -150], [8, -185], [14, -210]],
  // (round the lake's south shore)
  [[-8, -10], [-4, 30], [40, 36], [80, 30], [92, 18]],
];
/** Streams (metres, from source to mouth): one from a spring on the north hill down to the lake, with a fall on the
 * way; and the lake's outlet, west to the sea. */
const STREAMS: Pt[][] = [
  [[30, -176], [38, -152], [30, -128], [42, -104], [38, -80], [40, -60], [42, -46], [43, -32]],
  [[18, -22], [-20, -30], [-50, -24], [-80, -32], [-104, -24], [-124, -27], [-140, -26]],
];
/** A stream as it lies on the land: [x, z, the water bed's height], every half metre; and where its fall is. */
export interface Stream { /** [x, z, the bed's height, the water's height] */ pts: number[][]; fall: [number, number] | null }

/** Rounds an open line's corners (Chaikin's corner cutting), keeping its ends. */
function eased(line: Pt[], times = 3): Pt[] {
  for (let t = 0; t < times; t++) {
    const next: Pt[] = [line[0]];
    for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1]; next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    next.push(line[line.length - 1]);
    line = next;
  }
  return line;
}

// ---- the outlines ----
const MAIN = P([650,470, 720,420, 790,385, 860,380, 930,410, 950,470, 935,560, 960,620, 1020,640, 1100,600, 1140,545, 1200,540, 1290,570, 1370,640, 1420,740, 1440,830,
  1520,900, 1580,980, 1640,1100, 1650,1250, 1660,1400, 1640,1550, 1600,1680, 1540,1760, 1480,1790, 1440,1700, 1380,1600, 1300,1530, 1200,1470, 1100,1440, 1040,1440,
  960,1480, 880,1540, 780,1600, 680,1660, 560,1720, 440,1760, 370,1740, 350,1680, 420,1620, 520,1540, 600,1440, 650,1360, 600,1290, 585,1200, 590,1100, 560,1000, 530,930, 570,860, 590,760, 600,640, 620,540]);
const WEST = P([130,350, 200,335, 300,340, 390,400, 425,440, 440,560, 470,660, 500,740, 490,820, 430,900, 330,960, 230,990, 190,1040, 170,1120, 130,1190, 100,1180, 110,1080, 90,960, 75,820, 80,650, 100,500]);
const NE_ISLE = P([1470,540, 1510,525, 1522,580, 1500,640, 1470,632, 1455,580]);
const S_ISLE = P([850,1700, 950,1650, 1080,1640, 1200,1700, 1230,1760, 1160,1800, 1020,1790, 900,1770, 850,1740]);
const BARS = [P([1545,325, 1575,320, 1580,355, 1555,365]), P([1590,315, 1615,318, 1612,352, 1592,350]), P([1565,385, 1592,380, 1590,430, 1570,460, 1558,430]),
  P([1550,585, 1582,580, 1585,615, 1555,620]), P([1515,675, 1548,672, 1550,705, 1520,708]), P([685,1680, 720,1672, 752,1690, 745,1715, 700,1715])];
const HILL_N = P([735,430, 800,395, 900,395, 945,460, 932,560, 958,622, 1020,645, 1100,605, 1140,555, 1160,620, 1200,720, 1300,800, 1430,838, 1442,862, 1300,852, 1150,832, 1000,795, 880,762, 780,700, 732,610, 722,500]);
const HILL_S = P([670,1370, 760,1310, 860,1280, 940,1270, 980,1330, 1030,1380, 1045,1440, 960,1480, 880,1540, 780,1600, 680,1660, 560,1720, 440,1760, 380,1742, 378,1692, 450,1640, 540,1560, 620,1450]);
const ORCHARD = P([1140,558, 1220,545, 1300,578, 1370,648, 1412,740, 1424,822, 1340,812, 1250,762, 1180,692, 1142,622]);
const FOREST = P([1510,960, 1400,980, 1250,1020, 1130,1080, 1040,1150, 960,1210, 940,1270, 980,1330, 1030,1380, 1045,1440, 1100,1440, 1200,1470, 1300,1530, 1380,1600, 1440,1700, 1480,1790, 1560,1780, 1640,1690, 1680,1550, 1700,1400, 1690,1250, 1680,1100, 1620,960]);
const WEST_GREEN = P([250,620, 290,640, 330,720, 340,790, 280,850, 200,880, 180,840, 210,740, 230,660]);
// (where the shore is cliff: the north coast under the hill and the orchard, and the south hill's seaward side)
const CLIFFS = [P([948,455, 935,560, 960,620, 1020,640, 1100,600, 1140,545, 1200,540, 1290,570, 1370,640, 1420,740, 1440,820]), P([1030,1445, 960,1480, 880,1540, 780,1600, 680,1660, 560,1720, 450,1756])];
// (a low rocky bank: the forest's south shore)
const BANKS = [P([1045,1440, 1100,1440, 1200,1470, 1300,1530, 1380,1600, 1440,1700, 1470,1775])];
// (the wide black beaches of the drawing: the main island's west and east shores, the west island's east shore)
const BEACHES = [P([790,385, 720,420, 650,470, 620,540, 600,640, 590,760, 570,860, 530,930, 560,1000, 590,1100, 585,1200, 600,1290, 650,1360, 600,1440, 520,1540, 420,1620, 350,1680]),
  P([1450,840, 1520,900, 1580,980, 1640,1100, 1650,1250, 1660,1400, 1640,1550, 1600,1680, 1540,1760, 1490,1790]), P([390,400, 425,440, 440,560, 470,660, 500,740, 490,820, 430,900])];

/** Rounds an outline's corners (Chaikin's corner cutting, twice). */
function rounded(poly: Pt[], times = 2): Pt[] {
  for (let t = 0; t < times; t++) {
    const next: Pt[] = [];
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    poly = next;
  }
  return poly;
}

const cellOf = (m: number) => (m + EXTENT / 2) / CELL;

/** Fills an outline into a grid of bytes with `value` (even-odd, a row at a time). */
function fill(grid: Uint8Array, poly: Pt[], value: number, only?: (c: number) => boolean) {
  const pts = rounded(poly).map(([x, z]) => [cellOf(x), cellOf(z)] as Pt);
  let z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  for (let z = Math.max(0, Math.ceil(z0)); z <= Math.min(SIZE - 1, Math.floor(z1)); z++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= z && b[1] > z) || (b[1] <= z && a[1] > z)) xs.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(SIZE - 1, Math.floor(xs[k + 1])); x++) { const c = z * SIZE + x; if (!only || only(c)) grid[c] = value; }
  }
}

/** How far each cell is from the nearest cell that `is`, metres (a chamfer distance, two sweeps). */
function away(is: (c: number) => boolean): Float32Array {
  const d = new Float32Array(SIZE * SIZE), side = CELL, across = CELL * Math.SQRT2, n = SIZE;
  for (let c = 0; c < d.length; c++) d[c] = is(c) ? 0 : 1e9;
  for (let z = 0, c = 0; z < n; z++) for (let x = 0; x < n; x++, c++) {
    let v = d[c];
    if (x > 0) v = Math.min(v, d[c - 1] + side);
    if (z > 0) { v = Math.min(v, d[c - n] + side); if (x > 0) v = Math.min(v, d[c - n - 1] + across); if (x < n - 1) v = Math.min(v, d[c - n + 1] + across); }
    d[c] = v;
  }
  for (let z = n - 1, c = n * n - 1; z >= 0; z--) for (let x = n - 1; x >= 0; x--, c--) {
    let v = d[c];
    if (x < n - 1) v = Math.min(v, d[c + 1] + side);
    if (z < n - 1) { v = Math.min(v, d[c + n] + side); if (x < n - 1) v = Math.min(v, d[c + n + 1] + across); if (x > 0) v = Math.min(v, d[c + n - 1] + across); }
    d[c] = v;
  }
  return d;
}

/** Signed: metres inside (above zero) or outside (below) the cells that `is`. */
function inside(is: (c: number) => boolean): Float32Array {
  const out = away(is), inn = away((c) => !is(c));
  for (let c = 0; c < out.length; c++) out[c] = inn[c] > 0 ? inn[c] - CELL / 2 : -out[c] + CELL / 2;
  return out;
}

/** Marks the cells within a cell of a line. */
function line(grid: Uint8Array, pts: Pt[]) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.5));
    for (let s = 0; s <= steps; s++) { const x = Math.round(cellOf(a[0] + ((b[0] - a[0]) * s) / steps)), z = Math.round(cellOf(a[1] + ((b[1] - a[1]) * s) / steps)); if (x >= 0 && z >= 0 && x < SIZE && z < SIZE) grid[z * SIZE + x] = 1; }
  }
}
const near = (lines: Pt[][]) => { const g = new Uint8Array(SIZE * SIZE); for (const l of lines) line(g, l); return away((c) => g[c] === 1); };

/** A box blur of a 0/1 mask, `r` cells each way, twice: a soft edge about 2r cells wide. */
function soft(mask: (c: number) => boolean, r: number): Float32Array {
  let a = new Float32Array(SIZE * SIZE), b = new Float32Array(SIZE * SIZE);
  for (let c = 0; c < a.length; c++) a[c] = mask(c) ? 1 : 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let z = 0; z < SIZE; z++) { let sum = 0; const row = z * SIZE; for (let x = -r; x < SIZE; x++) { if (x + r < SIZE) sum += a[row + x + r]; if (x - r - 1 >= 0) sum -= a[row + x - r - 1]; if (x >= 0) b[row + x] = sum / (2 * r + 1); } }
    for (let x = 0; x < SIZE; x++) { let sum = 0; for (let z = -r; z < SIZE; z++) { if (z + r < SIZE) sum += b[(z + r) * SIZE + x]; if (z - r - 1 >= 0) sum -= b[(z - r - 1) * SIZE + x]; if (z >= 0) a[z * SIZE + x] = sum / (2 * r + 1); } }
  }
  return a;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface IslandMap {
  /** Which zone each cell is (an index into ZONES). */
  zone: Uint8Array;
  /** The ground, metres. */
  height: Float32Array;
  /** Metres inside the shore (below zero: out at sea). */
  shore: Float32Array;
  /** 0 to 1: how much each cell's shore is cliff, and how much wide beach. */
  cliff: Float32Array; beach: Float32Array;
  /** 0 to 1, soft-edged: how much each cell is forest, hill, orchard, the gold isles. */
  forest: Float32Array; hill: Float32Array; orchard: Float32Array; isle: Float32Array; bar: Float32Array;
  /** 0 to 1: the blue mountain; its flower field (the shelf half way up); a dirt path; the lake's water. */
  mount: Float32Array; field: Float32Array; path: Float32Array; lake: Float32Array;
  /** 0 to 1: the mountain's cedar grove (its second shelf); the ground beside a path, kept clear of trees and rock; a stream's water, and its wet banks. */
  grove: Float32Array; verge: Float32Array; stream: Float32Array; bank: Float32Array;
  /** 0 to 1: the strip of mud and sand at the lake's edge and along a stream's banks, where no grass grows. */
  beachy: Float32Array;
  /** Metres outside the lake's own outline (below zero: inside it). */
  lakeEdge: Float32Array;
  streams: Stream[];
  /** The lake's surface, metres. */
  lakeLevel: number;
}

/** Reads a grid between its cells at a place in metres. */
export function sample(grid: Float32Array, x: number, z: number): number {
  const u = Math.min(SIZE - 1.001, Math.max(0, cellOf(x))), v = Math.min(SIZE - 1.001, Math.max(0, cellOf(z)));
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * SIZE + i;
  return (grid[o] * (1 - f) + grid[o + 1] * f) * (1 - g) + (grid[o + SIZE] * (1 - f) + grid[o + SIZE + 1] * f) * g;
}

export function buildMap(seed = 7): IslandMap {
  // The drawing as a grid of zones, each outline bent a little so that no shore is a ruled curve.
  const drawn = new Uint8Array(SIZE * SIZE);
  fill(drawn, MAIN, Z.plains);
  fill(drawn, WEST, Z.isle);
  fill(drawn, NE_ISLE, Z.isle);
  fill(drawn, S_ISLE, Z.isle);
  for (const b of BARS) fill(drawn, b, Z.bar);
  fill(drawn, Array.from({ length: 64 }, (_, i): Pt => { const a = (i / 64) * Math.PI * 2; return [MOUNT.x + MOUNT.r * rim(a) * Math.cos(a), MOUNT.z + MOUNT.r * rim(a) * Math.sin(a)]; }), Z.mount);
  const isMain = (c: number) => drawn[c] === Z.plains || drawn[c] === Z.hill || drawn[c] === Z.forest || drawn[c] === Z.orchard;
  fill(drawn, FOREST, Z.forest, isMain);
  fill(drawn, HILL_N, Z.hill, isMain);
  fill(drawn, HILL_S, Z.hill, isMain);
  fill(drawn, ORCHARD, Z.orchard, isMain);
  fill(drawn, WEST_GREEN, Z.plains, (c) => drawn[c] === Z.isle);

  const bendX = createNoise(seed * 31 + 1), bendZ = createNoise(seed * 31 + 2);
  const zone = new Uint8Array(SIZE * SIZE);
  for (let z = 0, c = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++, c++) {
    const px = x * CELL, pz = z * CELL;
    const wx = 7 * fbm(bendX, px / 60, pz / 60, 3, 0.5) + 2 * fbm(bendX, px / 14 + 9, pz / 14, 2, 0.5), wz = 7 * fbm(bendZ, px / 60 + 4, pz / 60, 3, 0.5) + 2 * fbm(bendZ, px / 14, pz / 14 + 9, 2, 0.5);
    const sx = Math.min(SIZE - 1, Math.max(0, Math.round(x + wx / CELL))), sz = Math.min(SIZE - 1, Math.max(0, Math.round(z + wz / CELL)));
    zone[c] = drawn[sz * SIZE + sx];
  }

  const shore = inside((c) => zone[c] !== Z.sea);
  const hillIn = inside((c) => zone[c] === Z.hill);
  const toCliff = near(CLIFFS), toBank = near(BANKS), toBeach = near(BEACHES);
  const cliff = new Float32Array(SIZE * SIZE), beach = new Float32Array(SIZE * SIZE);
  for (let c = 0; c < cliff.length; c++) {
    cliff[c] = Math.max(1 - smooth(34, 80, toCliff[c]), 0.45 * (1 - smooth(20, 55, toBank[c])));
    beach[c] = (1 - smooth(45, 90, toBeach[c])) * (1 - cliff[c]);
  }
  const forest = soft((c) => zone[c] === Z.forest, 7), hill = soft((c) => zone[c] === Z.hill, 9), orchard = soft((c) => zone[c] === Z.orchard, 6), isle = soft((c) => zone[c] === Z.isle, 6), bar = soft((c) => zone[c] === Z.bar, 3), mount = soft((c) => zone[c] === Z.mount, 5);

  // The heights. A shore's profile is a beach's or a cliff's by how much of each it is; hills stand on that; the
  // plains roll a little, the forest more.
  const roll = createNoise(seed * 31 + 3), fine = createNoise(seed * 31 + 4), crest = createNoise(seed * 31 + 5);
  const height = new Float32Array(SIZE * SIZE);
  for (let z = 0, c = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++, c++) {
    const px = x * CELL, pz = z * CELL, d = shore[c], k = cliff[c], b = beach[c];
    let h: number;
    if (d > 0) {
      const wide = 9 + 22 * b;
      const sandy = 2.3 * smooth(0, wide, d) + 4.2 * smooth(wide, wide + 80, d);
      const steep = (11 + 3 * fbm(crest, px / 90, pz / 90, 2, 0.5)) * smooth(-1.5, 6.5, d) + 2 * smooth(6, 60, d);
      h = sandy + (steep - sandy) * k;
      const inland = smooth(4, 40, d);
      // (the hills: a broad rise with a ridge's unevenness on it)
      const up = smooth(-25, 120, hillIn[c]);
      const north = pz < EXTENT / 2 ? 1 : 0.8;
      h += inland * up * up * north * (42 + 18 * fbm(crest, px / 70 + 3, pz / 70, 3, 0.5) + 5 * fbm(fine, px / 22, pz / 22, 2, 0.5));
      h += inland * (1.1 + 1.6 * forest[c] + 0.6 * hill[c]) * fbm(roll, px / 55, pz / 55, 3, 0.5) * 2;
      h += inland * 0.35 * fbm(fine, px / 9, pz / 9, 2, 0.5);
      // (a sand bar stands a metre out of the water, with rock on it)
      if (zone[c] === Z.bar) h = Math.min(h, 0.5 + 1.1 * smooth(0, 6, d));
      // (the mountain: its profile by distance from its middle, with broken crag on its two steep bands)
      if (zone[c] === Z.mount) {
        const at = rho(px - EXTENT / 2, pz - EXTENT / 2), ridged = 1 - Math.abs(2 * fbm(crest, px / 26, pz / 26, 3, 0.55) - 1);
        h = 2.3 * smooth(0, 9, d) * ramp(MOUNT.r + 2, MOUNT.r - 8, at) + peak(at) + (ridged - 0.5) * 9 * crags(at) + (1.6 * fbm(crest, px / 40 + 7, pz / 40, 2, 0.5) + 0.5 * fbm(fine, px / 9, pz / 9, 2, 0.5)) * smooth(2, 12, d) * (1 - crags(at));
      }
    } else {
      const shelf = Math.max(-45, d / (7 + 6 * b)), drop = Math.max(-45, -3.5 + d / 3.2);
      h = shelf + (drop - shelf) * k;
    }
    height[c] = SEA + h;
  }
  // Where the mountain meets the main island the two heights are eased into one another, so there is no step at the seam.
  {
    const toMount = away((c) => zone[c] === Z.mount), toMain = away((c) => zone[c] !== Z.sea && zone[c] !== Z.mount && zone[c] !== Z.isle && zone[c] !== Z.bar);
    const seam: number[] = [];
    for (let c = 0; c < height.length; c++) if (zone[c] !== Z.sea && toMount[c] < 26 && toMain[c] < 26 && c % SIZE > 0 && c % SIZE < SIZE - 1 && c > SIZE && c < height.length - SIZE) seam.push(c);
    const next = new Float32Array(seam.length);
    for (let pass = 0; pass < 220; pass++) {
      seam.forEach((c, k) => { next[k] = (height[c - 1] + height[c + 1] + height[c - SIZE] + height[c + SIZE] + height[c]) / 5; });
      seam.forEach((c, k) => { height[c] = Math.max(SEA + 1.2, next[k]); });
    }
  }
  /** Sets the ground along a line to the line's own heights: level across within `flat` metres, eased back to the land by `reach`. */
  const bench = (line: number[][], flat: number, reach: number, only?: (c: number) => boolean) => {
    const cut = new Map<number, [number, number]>();
    for (const [x, z, hgt] of line) {
      const i0 = Math.floor(cellOf(x - reach)), i1 = Math.ceil(cellOf(x + reach)), j0 = Math.floor(cellOf(z - reach)), j1 = Math.ceil(cellOf(z + reach));
      for (let j = Math.max(0, j0); j <= Math.min(SIZE - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(SIZE - 1, i1); i++) {
        const dd = Math.hypot(i * CELL - EXTENT / 2 - x, j * CELL - EXTENT / 2 - z), c = j * SIZE + i, had = cut.get(c);
        if (dd < reach && (!had || dd < had[0])) cut.set(c, [dd, hgt]);
      }
    }
    for (const [c, [dd, hgt]] of cut) if (!only || only(c)) { const t = smooth(flat, reach, dd); height[c] = hgt * (1 - t) + height[c] * t; }
    return cut;
  };
  /** Banks a stream: wherever the land beside its channel is lower than a bank should be (it runs across a slope,
   * or past a hollow), the ground is raised to one, so the water is held on both sides all the way down. */
  const levee = (cut: Map<number, [number, number]>, only?: (c: number) => boolean) => {
    for (const [c, [dd, bed]] of cut) { if (only && !only(c)) continue; if (fromEdge[c] < 5 || shore[c] < 7) continue; const bank = bed + 0.85 * smooth(1.6, 3.0, dd), keep = smooth(5.2, 8.5, dd); height[c] = Math.max(height[c], bank * (1 - keep) + height[c] * keep); }
  };
  // The paths. On the mountain the path is cut into the slope as a bench, level across; elsewhere it only marks the
  // ground. Each of the mountain's shelves has a path round it too, to wander by.
  const way = mountPath();
  bench(way.map(([x, z, hgt]) => [x, z, SEA + 2.3 + hgt]), 2.2, 7, (c) => zone[c] === Z.mount);
  const lines = [...PATHS.map((l) => eased(l)), way.filter((_, i) => i % 8 === 0).map(([x, z]): Pt => [x, z])];
  // Every path is level from side to side: where one crosses a slope the ground is cut and filled under it, at the
  // land's own height along the path's middle (evened out along its length), so that nobody walks on a tilt.
  for (const l of PATHS.map((q) => eased(q))) {
    const pts: number[][] = [];
    for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let k = 0; k < steps; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps, 0]); }
    const raw = pts.map(([x, z]) => sample(height, x, z));
    pts.forEach((p, i) => { let sum = 0, n = 0; for (let k = Math.max(0, i - 6); k <= Math.min(pts.length - 1, i + 6); k++) { sum += raw[k]; n++; } p[2] = sum / n; });
    bench(pts.filter(([x, z]) => sample(shore, x, z) > 3), 2.2, 6.5);
  }

  // The mount's summit clearing (the one place the blue flowers and cedars are kept); the rest of it is forest, as
  // the main island's is, so everything that knows the forest (ground, grass, trees, the floor) covers it too.
  const field = new Float32Array(SIZE * SIZE), grove = new Float32Array(SIZE * SIZE);
  for (let z = 0, c = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++, c++) if (zone[c] === Z.mount) { const at = rho(x * CELL - EXTENT / 2, z * CELL - EXTENT / 2); field[c] = ramp(19, 13, at); }
  for (let c = 0; c < forest.length; c++) forest[c] = Math.max(forest[c], mount[c] * (1 - field[c]));

  // The lake: a shallow bowl let into the plain, its water level a little under the lowest ground round it.
  const lake = new Float32Array(SIZE * SIZE), fromEdge = new Float32Array(SIZE * SIZE).fill(1e9), bank1 = createNoise(seed * 31 + 7);
  // (how far a place is outside the lake's outline: the nearest of its basins' edges, each pushed in and out by a slow noise)
  const outside = (X0: number, Z0: number) => {
    // (the place is first moved by a slow noise, so the whole outline wanders; then small noise frets the edge)
    const X = X0 + 11 * fbm(bank1, X0 / 34 + 3, Z0 / 34, 2, 0.5), Zm = Z0 + 11 * fbm(bank1, X0 / 34, Z0 / 34 + 9, 2, 0.5);
    let d = 1e9;
    for (const [bx, bz, long, wide, turn] of BASINS) {
      const c = Math.cos(turn), sn = Math.sin(turn), u = ((X - bx) * c + (Zm - bz) * sn) / long, v = (-(X - bx) * sn + (Zm - bz) * c) / wide, e = (Math.hypot(u, v) - 1) * wide;
      // (a soft least: where two ovals meet they run into one another with no crease)
      const k = 9, h = Math.max(0, Math.min(1, 0.5 + (0.5 * (d - e)) / k));
      d = d > 1e8 ? e : d * (1 - h) + e * h - k * h * (1 - h);
    }
    return d + 3.2 * fbm(bank1, X0 / 8 + 40, Z0 / 8, 2, 0.5);
  };
  let lowest = Infinity;
  for (let k = 0; k < 2400; k++) { const X = LAKE.x + (((k * 37) % 120) - 60), Zm = LAKE.z + (Math.floor(k / 20) - 60), d = outside(X, Zm); if (d > 8 && d < 12) lowest = Math.min(lowest, sample(height, X, Zm)); }
  const lakeLevel = lowest - 0.35;
  for (let z = 0, c = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++, c++) {
    const X = x * CELL - EXTENT / 2, Zm = z * CELL - EXTENT / 2;
    if (Math.hypot(X - LAKE.x, Zm - LAKE.z) > LAKE.r + 22) continue;
    const d = outside(X, Zm);
    // (inside the outline the bed is set by how far in it is, whatever the land was: a hand deep at the edge, a metre
    // and a bit at its deepest, which is wading depth. Left to follow the land, the higher parts stood out as flats.)
    // (that is its margin. Further in the bed goes on down into a deep middle, deep enough to dive in.)
    // (a wading margin a few strides wide, then the bed drops away: all of the lake further than about 9 m from its shore is deep)
    if (d < 2) height[c] = Math.min(height[c], lakeLevel + 0.3 - 1.5 * smooth(2, -3, d) - LAKE_DEEP * smooth(-2.5, -9.5, d));
    // (and round the water the land comes down to it as a gentle beach, not a bank)
    const beach = smooth(11, 1, d);
    height[c] = Math.min(height[c], height[c] * (1 - beach) + (lakeLevel + 0.3 + 0.07 * Math.max(0, d)) * beach);
    fromEdge[c] = d;
  }

  // The streams. Each runs downhill all the way: its bed is never above the bed upstream of it. The hill stream has
  // a fall: over its steepest stretch the bed is held level on a ledge, then drops into a pool cut below it.
  const streams: Stream[] = STREAMS.map((course, n) => {
    const line = eased(course), pts: number[][] = [];
    for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5)); for (let k = 0; k < steps; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps, 0]); }
    const land = pts.map(([x, z]) => sample(height, x, z));
    // (the fall is where the hill is steepest under the stream: there the bed drops at once into a pool, and runs on
    // from the pool's level in a ravine until the hill has come down to meet it)
    let fall: [number, number] | null = null;
    if (n === 0) { let most = 0; const span = 16; for (let i = 40; i + span < pts.length * 0.62; i++) if (land[i] - land[i + span] > most) { most = land[i] - land[i + span]; fall = [i + span / 2 - 1, i + span / 2]; } }
    // (the bed is cut well below the land, so that the drawn ground, which is coarser than this map, still holds a
    // channel with banks; the water lies in it and the banks are what give the stream its edge)
    let bed = n === 0 ? land[0] - 1.3 : lakeLevel - 0.3;
    // (the lake's outlet leaves over a shallow sill, still under the lake's own water; beyond it the bed falls away
    // and the stream's water starts at the lake's level and comes down with the bed, so the two are one water)
    const bar = n === 1 ? Math.max(4, pts.findIndex(([x, z]) => sample(fromEdge, x, z) > 2.5)) + 8 : -1;
    // (which of the outlet's points are cut into the land: all but those well inside the lake, noted before the sill redraws the lake's outline)
    const cutHere = pts.map(([x, z]) => n !== 1 || sample(fromEdge, x, z) > -2);
    pts.forEach((p, i) => {
      p[4] = cutHere[i] ? 1 : 0;
      let depth = 0.45;
      if (n === 1 && i <= bar) { bed = lakeLevel - 0.3; depth = 0; }
      else if (n === 1 && i <= bar + 30) bed = Math.min(bed - 0.04, land[i] - 1.3);
      else if (fall && i === fall[1]) bed = Math.min(bed, land[i]) - 7;
      else bed = Math.min(bed - 0.003, land[i] - 1.3);
      bed = Math.max(bed, n === 0 ? lakeLevel - 0.45 : SEA - 0.6);
      p[2] = bed; p[3] = n === 1 ? Math.min(lakeLevel - 0.01, bed + depth) : bed + depth;
      // (the sill is part of the lake: the lake's outline is carried out along it)
      if (n === 1 && i <= bar) for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const ci = Math.round(cellOf(p[0])) + di, cj = Math.round(cellOf(p[1])) + dj; if (ci >= 0 && cj >= 0 && ci < SIZE && cj < SIZE) fromEdge[cj * SIZE + ci] = Math.min(fromEdge[cj * SIZE + ci], Math.hypot(di, dj) * CELL - 3); }
    });
    return { pts, fall };
  });
  // (at the fall the ground is a clean step: what is cut for the stream above the lip stops at the lip's line, and
  // what is cut for the pool and the ravine below starts at it, so neither slumps into the other)
  for (const st of streams) {
    if (!st.fall) { const line = st.pts.filter((p) => p[4] === 1); bench(line, 1.6, 5.4); levee(bench(line, 1.6, 8.5, () => false)); continue; }
    const lip = st.pts[st.fall[1] - 1], a = st.pts[st.fall[1] - 5], b = st.pts[st.fall[1] + 4], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / dl, dz = (b[1] - a[1]) / dl;
    const side = (c: number) => ((c % SIZE) * CELL - EXTENT / 2 - lip[0]) * dx + (Math.floor(c / SIZE) * CELL - EXTENT / 2 - lip[1]) * dz;
    bench(st.pts.slice(0, st.fall[1]), 1.6, 5.4, (c) => side(c) <= 0.2);
    bench(st.pts.slice(st.fall[1]), 1.6, 5.4, (c) => side(c) > 0.2);
    levee(bench(st.pts.slice(0, st.fall[1]), 1.6, 8.5, () => false), (c) => side(c) <= 0.2);
    levee(bench(st.pts.slice(st.fall[1] + 20), 1.6, 8.5, () => false), (c) => side(c) > 0.2);
    // (a pool under the fall, wide and round)
    const [x, z, hgt] = st.pts[st.fall[1] + 6];
    bench(Array.from({ length: 16 }, (_, k) => [x + 3 * Math.cos(k * 0.4), z + 3 * Math.sin(k * 0.4), hgt - 0.5]), 4.2, 9, (c) => side(c) > 0.2);
  }
  // (a spring's pool at the head of the hill stream)
  { const [x, z, hgt] = streams[0].pts[2]; bench(Array.from({ length: 12 }, (_, k) => [x + 1.5 * Math.cos(k * 0.52), z + 1.5 * Math.sin(k * 0.52), hgt - 0.25]), 2.8, 6.5); }
  const waters = new Uint8Array(SIZE * SIZE);
  for (const st of streams) line(waters, st.pts.map(([x, z]): Pt => [x, z]));
  // (the pools count as water too, all the way across: the spring's, and the one under the fall, on the fall's lower
  // side only. What is under them and round them is then bed and strand like the rest of the stream, with no grass.)
  { const disc = (x: number, z: number, r: number, ok?: (X: number, Z: number) => boolean) => { const n = Math.ceil(r / CELL), ci = Math.round(cellOf(x)), cj = Math.round(cellOf(z)); for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= SIZE || j >= SIZE || Math.hypot(di, dj) * CELL > r) continue; if (!ok || ok(i * CELL - EXTENT / 2, j * CELL - EXTENT / 2)) waters[j * SIZE + i] = 1; } };
    const head = streams[0].pts[2]; disc(head[0], head[1], 4);
    for (const st of streams) if (st.fall) { const lip = st.pts[st.fall[1] - 1], a = st.pts[st.fall[1] - 5], b = st.pts[st.fall[1] + 4], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / dl, dz = (b[1] - a[1]) / dl, pool = st.pts[st.fall[1] + 6]; disc(pool[0], pool[1], 7, (X, Z) => (X - lip[0]) * dx + (Z - lip[1]) * dz > 0.6); } }
  const toStream = away((c) => waters[c] === 1), stream = new Float32Array(SIZE * SIZE), bank = new Float32Array(SIZE * SIZE), beachy = new Float32Array(SIZE * SIZE);

  const toPath = near(lines), path = new Float32Array(SIZE * SIZE), verge = new Float32Array(SIZE * SIZE), wobble = createNoise(seed * 31 + 6);
  for (let z = 0, c = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++, c++) {
    lake[c] = fromEdge[c] < 6 ? smooth(lakeLevel + 0.05, lakeLevel - 0.25, height[c]) : 0;
    stream[c] = shore[c] > 0 ? 1 - smooth(2.2, 3.4, toStream[c]) : 0;
    bank[c] = shore[c] > 0 ? 1 - smooth(4, 9, toStream[c]) : 0;
    beachy[c] = shore[c] > 4 ? Math.max(1 - smooth(3.2, 4.8, toStream[c]), smooth(10, 5, fromEdge[c]) * smooth(lakeLevel + 1.3, lakeLevel + 0.7, height[c])) : 0;
    const wet = Math.max(lake[c] > 0.02 ? 1 : 0, stream[c]);
    path[c] = shore[c] > 1.5 ? (1 - smooth(0.9, 2.4, toPath[c] + 0.7 * fbm(wobble, (x * CELL) / 7, (z * CELL) / 7, 2, 0.5))) * (1 - wet) : 0;
    verge[c] = 1 - smooth(2.8, 6, toPath[c]);
  }
  return { zone, height, shore, cliff, beach, forest, hill, orchard, isle, bar, mount, field, path, lake, lakeLevel, grove, verge, stream, bank, beachy, lakeEdge: fromEdge, streams };
}

/** The zone at a place in metres. */
export const zoneAt = (map: IslandMap, x: number, z: number): Zone => ZONES[map.zone[Math.min(SIZE - 1, Math.max(0, Math.round(cellOf(z)))) * SIZE + Math.min(SIZE - 1, Math.max(0, Math.round(cellOf(x))))]];
