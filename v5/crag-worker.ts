// Builds one piece of a Crag recipe off the page's thread and hands it back (as Crag's own bench does).
import { build, BUDGET, type Recipe, type Rock } from '@crag/core';

// Crag bakes a block's or a cliff's maps at 4,096 pixels a side (four maps: 256 MB for one rock, about 80 seconds to
// build), which is right for one rock looked at closely and far too much for an island of over a hundred different
// rocks. Its build has no option for the maps' size, so the budget it reads is set here, in this worker's own copy of
// it, before each build (the tool's files are not touched), to the size the page asks for: 1,024 (rock.ts says why;
// 2,048 until 5 December, as the WebGL island's rock had).

const scope = self as unknown as { postMessage(message: { rock?: Rock; error?: string }, transfer: Transferable[]): void; onmessage: ((e: MessageEvent<{ recipe: Recipe; piece?: string; detail?: number; map?: number }>) => void) | null };
scope.onmessage = (e) => {
  try {
    // (below 1,024 the smaller rocks' maps are held to the same size too: a phone's whole island of rock is then a sixth of a gigabyte)
    const map = e.data.map ?? 1024, budget = BUDGET as unknown as Record<string, { map: number }>;
    budget.block.map = budget.cliff.map = map; budget.boulder.map = Math.min(1024, map); budget.stone.map = Math.min(512, map);
    const rock = build(e.data.recipe, { ...(e.data.piece ? { piece: e.data.piece } : {}), /* (half of each level's triangle budget, which Crag doubled for its fullest level on 2026-12-01: an island of rock wants the lighter one) */ detail: e.data.detail ?? 0.5 }), transfer: Transferable[] = [];
    for (const p of rock.pieces) for (const l of p.levels) for (const a of [l.positions, l.normals, l.tangents, l.uvs, l.indices, l.weld, l.maps?.colour, l.maps?.normal, l.maps?.orm, l.maps?.height]) if (a) transfer.push(a.buffer as ArrayBuffer);
    scope.postMessage({ rock }, transfer);
  } catch (err) { scope.postMessage({ error: String(err) }, []); }
};
