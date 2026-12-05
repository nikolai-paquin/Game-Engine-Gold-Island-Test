# Island 4 (the tools' own island): what the WebGPU tools gave, and what was still missing

The fourth island is new. It is not a port of the earlier islands: no map, shader or planting of theirs is in it.
Each WebGPU tool does the job it was made for, and `v4/main.ts` (about 200 lines) only stands them together.
Nothing in the tools' own folders was changed. The other islands are untouched (`src/`, `v2/`, `v3/`).

| Tool | What it does here |
|---|---|
| Terrain | The land from a recipe (`build`): heights, rivers, a lake, cliffs, arches. Its own land mesh, levels of detail and ground packs; its sea with surf, sky, daylight, the land's own shadow, haze, blowing sand and footprints; where a walker may stand. |
| Foliage | Where plants stand (`scatter`, by masks read from the land's own ground shares); its forest (`createForest`: 11,000 trees and shrubs of six kinds, four levels of detail each, impostors, shadows); its grass field (`createGrassField`). |
| Crag | Three limestone rocks built from its recipes and stood in Terrain's slots for a loose rock, an outcrop and a piece of cliff (`terrain.setModels`). |
| Natural Textures | The walker's cloak and boots. |

The picture is finished Terrain's way: the renderer has no tone curve of its own and every material, Foliage's and
Crag's too, ends with Terrain's `screen.finish` (exposure, tone curve, haze), so everything is under one light and air.

## Measured (2026-12-02, this machine, the preview pane at 1024 x 768, picture ratio 1.25, four samples a pixel)

The graphics card's own time for a frame (`v4.html?timing`, the fastest of ten frames), and the page's own.

| View | Card | Page | Draw calls |
|---|---|---|---|
| Open ground among trees, on foot | 4 to 10 ms | about 3 ms | 76 to 126 |
| The whole island from above | 8.7 ms | 2.3 ms | 59 |

Island 3 (the port) read 12 to 16 ms on the card at a lower picture ratio, with about 600 draw calls. Loading: 17
seconds to walking (the land 4, the forest 9, bark and materials 4), every visit; three rocks build behind the walk.

## What was still missing

### Terrain

| Missing | What stands in | Where |
|---|---|---|
| Its stage (which has the lighting, the walk view and the loop ready-made) draws the land as a model on a table, scaled to ten units across: nothing else measured in metres (a forest, a walker) can stand on it. | The island is its own host in metres, and repeats the stage's lighting sums (sun, sky, exposure, shadow box) from its source. | `v4/main.ts` |
| No walker beyond its stage's: no figure, jump, swimming or view from under water. | The earlier islands' walker; under water there is no view of its own on this island. | `v3/player.ts` |
| A model slot takes several levels of detail but one material for them all. | One level of each Crag rock is used at every distance (see Crag). | `v4/rock.ts` |
| Nothing says where a walker might begin (open, level ground near a shore). | A search over the land for such a place. | `v4/main.ts` |

### Foliage

| Missing | What stands in | Where |
|---|---|---|
| Its materials write their own tone curve; to be under another tool's light and haze each must be found and ended again, after every bake that uses it. | Every material under the forest and the grass is ended with Terrain's screen step once the bakes are done. | `v4/main.ts` |
| Its scatter takes masks as functions but knows nothing of a Terrain land's ground shares. | The masks are read here from the land's shares of grass and soil. | `v4/main.ts` |
| No undergrowth for a host land in one call: its grown grounds lay a floor of their own, and its ring of small plants (ferns, flowers, litter) is not offered apart from them. | None: the island has trees, shrubs and grass, and no ferns, flowers or leaf litter. | - |
| Its grass field's colour is the recipe's, not the land's: it reads darker than Terrain's grass ground beyond its reach. | Left as it is. | - |

### Crag

| Missing | What stands in | Where |
|---|---|---|
| Each of a rock's levels of detail has maps of its own, laid out its own way, so its levels cannot share the one material a Terrain slot takes. | Level 1 alone is handed over, three times, for every distance. | `v4/rock.ts` |
| No build option for the maps' size, and no way to leave out the close-up relief when standing many (as island 3). | The island's build worker lowers the budget; the relief is turned off when the meshes are made. | `v3/crag-worker.ts`, `v4/rock.ts` |
| Built rock is not kept between visits. | Three rocks are built behind the walk on every visit (a few seconds each). | `v4/rock.ts` |

## Not there, or not checked

- Under water (swimming works; the view from below is not drawn).
- Ferns, flowers, litter, sea plants; rock along the shore beyond what Terrain's slots place.
- The river and the lake were not looked at closely; no waterfall came out of this seed.
- Not walked by its owner yet: it was checked with a free camera at the start, in open ground, at the shore and
  from above, and the walker was moved a few metres.
