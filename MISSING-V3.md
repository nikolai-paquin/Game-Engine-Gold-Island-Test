# Island v3 (WebGPU): what the tools' WebGPU versions gave, and what was still missing

The third island is the second one (the Japanese island, `v2/`) rebuilt on WebGPU: the same map, the same plants,
rock and water, drawn with three's `WebGPURenderer` and the four tools' WebGPU versions. It lives in `v3/`; the
first two islands are untouched in `src/` and `v2/`. Nothing in the tools' own folders was changed.

The first island's list is [MISSING.md](MISSING.md); the second's is [MISSING-V2.md](MISSING-V2.md). This file says
what changed for the third.

## Keeping the first two islands

Three of the tools no longer hold their WebGL code in their folders: Terrain deleted its WebGL adapter
(`packages/three`), and Crag and Natural Textures are WebGPU only on their working branches. Islands 1 and 2 are
WebGL, so the last WebGL version of each is kept here as a snapshot in `tools-webgl/`, taken with `git archive`
(which only reads the tool's folder): Terrain at `12c0a36`, Crag at `main`, Natural Textures at `main`. Foliage's
WebGL version is still its own folder; its WebGPU port is a second folder ("Foliage WebGPU").

`vite.config.ts` reads a tool by who asks: `src/` and `v2/` get the WebGL versions, `v3/` and the WebGPU tools' own
files get the WebGPU ones. The import names are the same in all three islands.

## Measured (2026-12-02, this machine, the preview pane at 1024 x 768)

> **Correction, later the same day (see MISSING-V5.md, step 7).** Every graphics-card time in this file is three's
> sum of its render passes' durations, and on this card those passes overlap, so the same milliseconds are counted
> several times. Measured from the first pass's start to the last pass's end, island 3 takes 3.2 to 6.3 ms a frame at
> six spots, not 15 to 100. What was dearer than what still holds; the sizes do not. The page's own times below are
> not affected.

The graphics card's own time for a frame, from three's timestamp queries (`v3.html?timing`): the fastest of a dozen
frames, since single readings moved by 10 ms with other work on the card.

After tuning (picture ratio 1, FXAA):

| View | Island 3 (WebGPU) |
|---|---|
| The lake | 15.5 ms |
| The waterfall | 15.5 ms |
| The forest from the plain | 11.7 ms |
| Inside the forest | 13.7 ms |

Island 2 read 13 to 16 ms at the lake and waterfall and 10 to 13 ms at the forest on 2026-11-30, at picture ratio
1.25 with four samples a pixel and by another method, so the two are now in the same range but island 3 is drawing
fewer pixels to get there. They have not been measured side by side.

What the tuning found, inside the forest at a full-screen window's pixel count (ratio 2 in the pane, 3.1 million pixels):

| Change | Frame |
|---|---|
| As first ported (four samples a pixel) | 35 ms |
| FXAA in place of the four samples | 24.5 ms |
| Hard shadows in place of filtered ones (measured, not kept) | about 3 ms less |
| Shadow map at 2,048 not 4,096; half the trees in the shadow pass; nearer levels of detail | no change |

At that pixel count the ground and the picture's finish are 4 ms together; the trees are about 18, the ring of
ground plants about 13 and receiving shadows about 11 (by hiding each; they overlap). So the cost is the plants'
shading by the pixel, not triangles or what casts shadows, and the lever is how many pixels are drawn.

Loading with the rock kept: 43 seconds to walking (plants 22, bark and forest 7, rock 3, preparing the materials
10). A first visit also builds 125 kinds of rock, about 90 seconds, on the loading screen.

## The page's own time (2026-12-02, later the same day)

The island was still laggy after the tuning above, because all of that measured the graphics card and none of it
the page. The page's own time for a frame is now shown in the corner (`page X ms`), and it was the problem: 9.8 ms
standing still and 17 to 21 ms walking, almost all inside three's renderer, against about 3 ms on island 4.

| What it was | Page time it cost | What was done |
|---|---|---|
| The beach shingle (Crag's `createScatter`): eight meshes each with room for 60,000 stones, all of that room (about 30 MB) sent to the graphics card on every frame of a walk, to draw under 900 stones. | 11 ms walking | Laid again only when the eye has moved 0.6 m or turned; and only the part of each buffer that holds stones is sent. |
| The ring of ground plants: 115 meshes, each with room for 1,024 copies whether it held any or not. | 5 ms standing | Room by kind (256, 512 or 1,024); a mesh with no copies is hidden; laid again every metre, not every half. |

After: 5.8 ms standing, 7 to 9 ms walking, 12.6 ms turning on the spot (which brings 250 more draw calls into
view). Nothing was taken off the island.

Two things tried and not kept: choosing each kind of rock's levels less often (all 125 kinds every frame cost the
page nothing measurable: I had blamed the rock, wrongly, because freezing its update also froze the shingle's); and
Crag's `compute` mode for the rock (12.6 ms standing against 5.8, and a 29-second first frame while 125 sets of
compute passes compiled). `?rocklists=card` turns it on.

What is left is three's own bookkeeping for about 365 draw calls. Island 4 has 60 to 125.

## After the owner's playtest (2026-12-02, a ten-minute recorded walk)

| What was seen | Cause | What was done |
|---|---|---|
| Rock smooth and brown, like putty. | Island 2's pitted grain, tone and relief on rock were the island's own layer; the port dropped it, taking Crag's new close-up detail to stand in. That detail comes in only nearer than a walker stands. | The layer is back, written as nodes on Crag's layers (`v3/rocklook.ts`). Side by side with island 2 the beach boulders now match. |
| Far trees and thin grass pixelated; leaves coarse. | The picture had been dropped to ratio 1 with FXAA to save the graphics card, when the lag was the page's. Only real samples hold a leaf smaller than a pixel. | Four samples a pixel and ratio 1.25 again, as island 2 (`?aa=0` gives FXAA back). The picture steps down by itself if the frame rate falls. |
| Very laggy at first. | The first frames after loading took half a second to a second each while the renderer made ready what `compileAsync` had not (shadow passes, the finish, levels of detail). | Twelve frames are drawn behind the loading screen, looking all the way round. The first frame of the walk now takes 6 ms of page time. |
| A tree changing model right in front of the walker (the blue cedars). | The grown cedar handed over to its thinned form at 14 m, which for a needle tree is plainly coarser. | The grown cedar is kept to 32 m (there are nine). |
| The summit's flower field thin. | Not reported, found beside island 2: the ring's smaller buffers held 256 of each flower. | 512 for the field's flowers. |

Looked at and found the same as island 2: the old stump (its wide top is the model's), the fallen log, and the
black conifers on the mount (redwoods against the low sun, black in island 2 as well).

The summit clearing is the dearest view on either island: 20 million triangles, 32 ms on the card in island 2 and 60
to 80 ms here, nearly all of it the ring of ground plants. Foliage's WebGPU materials cost about two and a half
times its WebGL ones for the same triangles.

## The ground plants' cost on the graphics card (2026-12-02, after the playtest)

With four samples a pixel and ratio 1.25 back, the summit's clearing was 94 to 104 ms a frame on the card, and 12 ms
without the ring of ground plants. What it was, found by hiding parts:

| What | Cost | What was done |
|---|---|---|
| The stems of the small plants. A stem wears Foliage's bark material; on WebGPU that was 26 to 44 ms of the frame for stems a few pixels wide (some 30 meshes of under 300 triangles a copy). Asking the material to leave out its relief march (`barkRelief: 'none'`) changed nothing. | 26 to 44 ms | In the ring a stem is a plain material in the recipe's bark colour, in Foliage's own wind (`addWind`). Stones, stumps and logs keep the tool's bark. |
| Every ring kind drawn whole to its full reach: 11.8 million triangles. | About 10 ms | The heavy kinds have a lighter form (grown at a third of the detail) beyond a few strides, and the full one near, as the pampas had: 6 million triangles. |

After, in the preview pane at 1024 x 768, ratio 1.25, four samples a pixel:

| View | Island 3 | Island 2 |
|---|---|---|
| The summit's clearing | 31 ms | 32 ms |
| Inside the forest | 24 ms | 15 ms |
| The forest from the plain | 21 ms | 10 to 13 ms |
| The waterfall | 17.5 ms | 13 to 16 ms |
| The lake | 15 ms | 14 to 15 ms |

Island 3's are the fastest of ten frames from three's timestamp queries; island 2's are from its WebGL timer on
earlier days, so the two columns are near but not the same measure.

## What the WebGPU tools now do that the island had to build

| Was the island's own (v2) | Now the tool's (v3) |
|---|---|
| Many copies of a rock at levels of detail, each chosen every frame, fading between levels, shadows kept when out of sight (`v2/levels.ts`). | Crag's `standMany()`, which took the island's design in. |
| The ground's colour faded onto each rock's foot, following each copy's own place (`v2/rocklook.ts`). | Crag's `createFoot()`, handed the island's height grid. |
| A fine grain on rock near the eye (`v2/rocklook.ts`). | Crag's close-up grain (its relief is left off: see below). |
| Eight ground-pack pictures loaded one by one. | Terrain's `loadGroundPacks()`: three stacked pictures. |

## Still missing, and what stands in

### Terrain (World Builder)

| Missing | What stands in | Where |
|---|---|---|
| Still no host-made ground: its land material takes no host splat maps, paths, lake or stream masks. | The island's own ground mesh and shader, rewritten as a node material; the tool's own land is taken out of its group. | `v3/ground.ts`, `v3/main.ts` |
| No settings for the shallows' colour, clearness or foam, and the sea's shader is one compiled function that a host cannot change (v2 changed three lines of it by text). | The sea's see-through-ness is raised with distance from outside, on its material's opacity node, so it still closes over away from the eye. The shallows over black sand and the foam are the tool's own now: paler and milkier than v2's. | `v3/sea.ts` |
| Still no view from under water. | The island's own, rewritten as nodes; the water all round takes the sky's place as the scene's background. | `v3/underwater.ts` |
| Its sky is a background node now, not a mesh: nothing says so to a host that hid the old mesh. | The scene's `backgroundNode` is set to it, and swapped under water. | `v3/light.ts`, `v3/underwater.ts` |

### Foliage

| Missing | What stands in | Where |
|---|---|---|
| A host's instanced mesh of more than 1,024 copies of a leafy plant fails to compile (the copy's matrix becomes four vertex inputs, over WebGPU's sixteen) and is silently not drawn. | The island's rings hold at most 1,024 copies of a kind. | `v3/flora.ts` |
| Its bark material on a small plant's stem costs tens of milliseconds a frame on WebGPU, and `barkRelief: 'none'` does not change that. | Ring plants' stems are a plain material in Foliage's wind. | `v3/flora.ts` |
| Every material writes its own tone curve unless told not to, and each bake switches that back on. | `screenOutput` is set to 0 before every frame, so the island's one tone curve and grade apply. | `v3/main.ts` |
| Still no grass field, no shared placing fields, no rings laid round a walker as one call (as v2). | As v2, with the grass's and falling leaves' shaders rewritten as nodes. | `v3/grass.ts`, `v3/leaves.ts`, `v3/flora.ts` |

### Crag

| Missing | What stands in | Where |
|---|---|---|
| No build option for the size of the baked maps: a block's or a cliff's are 4,096 pixels a side (256 MB and about 80 seconds for one rock), which an island of 125 kinds of rock cannot hold or wait for; they were too large for the browser's store too, so nothing was kept between visits. | The build's budget is lowered to 1,024 in the island's own build worker before building. | `v3/crag-worker.ts` |
| `createScatter`'s buffers are as large as its cap, which counts stones as if they lay everywhere, and each laying sends the whole of them. | See the page's own time, above. | `v3/rock.ts` |
| `standMany()` cannot leave out the close-up relief, which marches every near pixel into the height map: 35 ms of a frame at the waterfall. | The meshes are made first with `createRock(rock, { detail: { relief: 0, grain: 1 } })` and handed to `standMany()` as a rock already loaded. | `v3/rock.ts` |
| Still nothing places rock along a coast, a stream or round a waterfall, and nothing gives a rock's top for a walker (as v2). | As v2. | `v3/rock.ts` |
| A first visit's build of an island's rock has no progress to show and nothing to say when it is done but each promise. | The loading screen waits for the rock and shows how many kinds stand so far. | `v3/main.ts` |

### three.js on WebGPU (not the tools')

| Fact | What the island does | Where |
|---|---|---|
| A point is one pixel. | Mist and motes are instanced sprites. | `v3/water.ts`, `v3/extras.ts` |
| A 32-bit float picture is read cell by cell, never smoothly. | The shore-distance picture is 16-bit float. | `v3/ground.ts` |
| The scene's picture is drawn once a browser frame however often it is asked, so frames cannot be timed back to back. | `?timing` and `game.gpu()` read three's timestamp queries. | `v3/main.ts` |
| Four samples a pixel cost 11 ms of a 35 ms frame with leaves filling the view. | Edges are smoothed afterwards (three's FXAA node); `?aa=4` draws the samples for comparison. | `v3/look.ts` |
| A material's program is built the first time it is drawn, which hitches as new things come into view. | Before the walk every mesh is shown with one copy and `renderer.compileAsync()` prepares the scene. | `v3/main.ts` |

## Not the same as island 2 yet

- The sea's shallows and foam (above).
- The rock's surface: lighter maps (1,024 against 2,048) and Crag's newer surface; it reads browner and smoother.
- The grass's back-light is not held back in shade.
- The picture is drawn at ratio 1 with FXAA, where island 2 is at 1.25 with four samples a pixel: a little softer.
- Not walked by its owner yet: it was checked with a free camera at the start, the forest, the lake (above and
  under water), the waterfall and the sea bed.
