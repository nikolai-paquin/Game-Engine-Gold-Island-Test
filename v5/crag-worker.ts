// Builds one piece of a Crag recipe off the page's thread and hands it back (as Crag's own bench does).
import { build, BUDGET, type Recipe, type Rock } from '@crag/core';

// Crag bakes a block's or a cliff's maps at 4,096 pixels a side (four maps: 256 MB for one rock, about 80 seconds to
// build), which is right for one rock looked at closely and far too much for an island of over a hundred different
// rocks. Its build has no option for the maps' size, so the budget it reads is set here, in this worker's own copy of
// it, before anything is built (the tool's files are not touched): 2,048, as the WebGL island's rock had (its Crag's
// own figure then). Island 3 took 1,024. See MISSING-V5.md.
(BUDGET as unknown as Record<string, { map: number }>).block.map = 2048;
(BUDGET as unknown as Record<string, { map: number }>).cliff.map = 2048;

const scope = self as unknown as { postMessage(message: { rock?: Rock; error?: string }, transfer: Transferable[]): void; onmessage: ((e: MessageEvent<{ recipe: Recipe; piece?: string; detail?: number }>) => void) | null };
scope.onmessage = (e) => {
  try {
    const rock = build(e.data.recipe, { ...(e.data.piece ? { piece: e.data.piece } : {}), /* (half of each level's triangle budget, which Crag doubled for its fullest level on 2026-12-01: an island of rock wants the lighter one) */ detail: e.data.detail ?? 0.5 }), transfer: Transferable[] = [];
    for (const p of rock.pieces) for (const l of p.levels) for (const a of [l.positions, l.normals, l.tangents, l.uvs, l.indices, l.weld, l.maps?.colour, l.maps?.normal, l.maps?.orm, l.maps?.height]) if (a) transfer.push(a.buffer as ArrayBuffer);
    scope.postMessage({ rock }, transfer);
  } catch (err) { scope.postMessage({ error: String(err) }, []); }
};
