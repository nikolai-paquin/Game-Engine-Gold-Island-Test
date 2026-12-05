# What the tools did not have

Rows marked **(v2)** were found building the second island (the Japanese rebuild, 2026-11-30). What the tools have
since taken over from this list (cheap bark, a middle tree model, drawing a forest, large rocks, plants under water)
is in [MISSING-V2.md](MISSING-V2.md).

## Second pass: what was replaced after the first build

The first build used each tool as far as it would go. It looked good close to a tree or a rock but was slow, popped
in badly, and had weak ground and grass. The second pass kept the tools where they were strong and replaced the
parts below. These are the changes to consider making in the tools themselves.

| Replaced | With | Result | Tool it points at |
|---|---|---|---|
| The Terrain tool's own drawing of the land (16 textures, no shadow map, a second render pass, a separate shadow sheet) | One ground mesh shaded from shared world pictures: heights, and two pictures of what lies where. Zone tints, grain from the tool's ground packs at two sizes, rock laid three ways on steep faces, wet sand, real shadows in one pass. | One pass, shadows on the ground, colour varies by zone | Terrain, Texture Studio |
| Foliage grass patches (about 2,500 triangles each, 1,100 of them, built on the CPU as you walk, reaching 58 m) | A grass field of 281,000 small tufts in 3 draw calls, placed in the shader from the same world pictures, reaching 130 m, each tuft fading out at its own distance | Thick grass to 130 m with no squares appearing; no work per step | Foliage |
| Foliage's `addImpostors` (every near tree drawn whether seen or not, swap at 64 m) | Each tree chosen copy by copy every frame: mesh near, the tool's own impostor bake beyond, nothing when out of sight | Swap moved out to 74 m; trees behind you are not drawn | Foliage |
| Crag's `standRock` (146 separate objects) and its build on every visit | Instanced copies at Crag's own four detail levels; built rock kept in the browser's store | 12 draw calls for all cliffs; cliffs present at load after the first visit | Crag |
| Fixed quality | Picture sharpness, then grass density, step down if frames run slow | Slower machines stay playable | all |

## Third pass: pop-in and a washed-out look

| Problem | Cause | Fix here | Tool it points at |
|---|---|---|---|
| Shadows came and went as you turned | Trees out of sight were dropped from the shadow map too | Out-of-sight trees near the walker are still drawn into the shadow map | Foliage, Crag |
| Trees visibly swapped to flat impostors at 74 m | No middle model, and no blend at the swap | A third level between mesh and impostor (the same recipe at a tenth of the detail, out to 108 m), with a dithered cross-fade at each hand-over | Foliage |
| Ferns and leaf litter appeared in squares | Laid a cell at a time | Each plant has its own distance and grows in over the last stretch | Foliage |
| Bare | About 1,000 trees, because each near tree cost about 5,000 triangles | With the cheap middle model, 2,700 trees and shrubs: a denser forest, copses on the plains, shrubs on the hills | Foliage |
| Grey and washed out | Truthful daylight and muted natural colours, a plain sky, no finishing | A lower sun, clearer air, warm haze, high cloud, a little glow, and a grade (contrast, fuller colour, warmth, dark corners) | Terrain (sky), all |

## Fourth pass: the lag, measured

Frame time was measured by drawing frames back to back and waiting for the graphics card each time
(`game.bench()` in the browser console; it is true even in a hidden tab, where the frames-per-second counter is not).

| Place | Before | After |
|---|---|---|
| Forest | 38 ms a frame (26 fps) | 15 to 17 ms (about 60 fps) |
| Plains | 11 ms | 11 ms |
| Hill, orchard, beach, cliffs | not measured | 7 to 10 ms |

| Finding | Fix here | Tool it points at |
|---|---|---|
| The Foliage tool's bark shader was 24 ms of the forest's 38. It marches a relief 20 steps for every pixel of every trunk, and in a forest trunks are most of the picture. Leaves, grass and shadows together were a few milliseconds. | Only trunks within 11 m wear it. Beyond that the same mesh wears plain bark (the recipe's colour, with birch marks drawn on for pale bark). | Foliage: bark needs a cheap distance form, or far fewer steps away from the eye |
| The picture went blank for a frame now and then | The automatic quality stepped down, then back up, over and over; each change of size showed a blank frame. It now only steps down, and resizes just before a frame is drawn. | — |
| Specks of gold flickering | Two likely causes, both reduced: the cross-fade between tree levels was 24 m wide, so hundreds of trees were half-dithered at once (now about 12 m); and the glow pass was catching sunlit leaves (its threshold is nearly doubled). Not confirmed by eye in motion. | — |
| The forest was dark and mixed | It is now an aspen and birch grove: pale trunks bare for half their height, a high gold canopy, leaves that glow a little in shade, softer shadows, far fewer shrubs, and leaves drifting down. 3,500 trees and shrubs on the island. | Foliage: recipes need a "grove" form (clear trunk, high crown) |

The shared idea: the ground, the grass and the placing of plants all read the same few world pictures. None of the
tools has such a contract today; each carries its own.

Still the tools' own: the sea, surf, sky and daylight (Terrain), every tree, fern, leaf, log and stone and the tree
impostor bakes (Foliage), the basalt rock (Crag), the ground packs' grain and the walker's clothes (Texture Studio).

Everything below was needed for the island and was not in the four tools, so it was built here in three.js.
Each entry says where the stand-in lives. Nothing in the tools' own folders was changed.

## Terrain (World Builder | Terrian builder)

| Missing | What was done instead | Where |
|---|---|---|
| No way to give it a drawn map, a mask or a heightmap. Its form is noise plus at most 12 guides. | The drawing was traced by hand into outlines, turned into zone, shore, cliff and height grids, and handed to the tool as its own `TerrainData`. The tool's renderer, sea, surf, sky, ground packs and shadow then run on it. Its erosion and rivers were not used, because they only run on its own noise form. | `src/map.ts`, `src/land.ts` |
| No painted control of which ground lies where (its rules are slope and height only). | Shares of each ground kind are worked out from the map's zones. | `src/land.ts` |
| Only one turf and one earth per land, and one colour per kind. | The forest floor borrows the `soil` kind with the `forest-floor` pack; the far colour picture is tinted by zone afterwards. | `src/land.ts` |
| Its land shader uses all 16 texture slots, so it cannot receive a shadow map, and in three.js 0.187 it stops compiling if any shadow-casting light is in the scene. | Its drawing of the land is left out and the ground is drawn here (second pass, above). | `src/ground.ts` |
| No walker with physics: its walk view climbs cliffs and walks on water. | First and third person walker with gravity, jump, slope limit, swimming and obstacles. | `src/player.ts` |
| Its stage scales every land to 10 units, so its lighting set-up cannot be reused in a scene measured in metres. | The same sky and daylight model set up again for a metre-scale scene, with a warmer haze. | `src/light.ts` |
| No 3D model library in "World Builder Kit 3D models" (only timber, a fence and a footbridge). | Not used. Rock came from the Stone-Cliff Generator and the Foliage tool instead. | — |
| **(v2)** Still no way to give it a drawn map, a heightmap or a mask. Checked again at its latest version. | The same hand-traced map and hand-made `TerrainData`. | `v2/map.ts`, `v2/land.ts` |
| **(v2)** No sea seen from below, no water depth and no sea-floor kind (sand, shingle, reef). Crag has written this up as an ask (`TERRAIN-ASK-SEA.md`); it is not done. | The island's own underwater view. | `v2/underwater.ts` |
| **(v2)** No black sand, shingle, scoria, cobble or leaf-litter ground pack, and it cannot take a Crag ground as a pack (Crag's `TERRAIN-ASK-GROUND.md`). | Black sand is still the sand pack under a dark colour; no cobble bank behind the beaches. | `v2/land.ts` |
| **(v2)** No tide: a sea level only, so nothing says where the wet band, the wrack line and the tide marks on rock should fall. | Fixed heights above the sea. | `v2/flora.ts`, `v2/rock.ts` |
| **(v2)** No settings for the shallows' colour and clearness, and foam is one flat white. The shallows are a pale, half-opaque turquoise that reads as milk over black sand. | Three lines of its sea shader are changed after it is put together; this breaks if the shader's text changes. | `v2/sea.ts` |
| **(v2)** The sea does not darken with depth seen from above. | Not done. | — |
| **(v2)** The sea is equally clear at any distance: from the shore the sea floor shows out to the land's edge, and with it the edge and whatever a host is still laying under water. | Its shader changed so the water closes over between 14 and 46 m from an eye above it. | `v2/sea.ts` |
| **(v2)** No standing water above the sea without a river to fill it: a lake cannot simply be put at a level. | The lake's bowl is cut into the map here and its water is a sheet of the island's own, wading depth only (the walker's swimming knows one water level). | `v2/map.ts`, `v2/water.ts` |
| **(v2)** No paths: no trodden-earth layer along a line, and nothing that cuts a path into a slope as a bench. | Paths are lines in the island's map, drawn by its ground shader, cleared of grass and plants; the mountain's path is cut level into the slope at a grade of 1 in 5. | `v2/map.ts`, `v2/ground.ts` |
| **(v2)** No way to raise a mountain to a given profile, or to keep a path's grade walkable on one: a peak's shape and the path up it have to be worked out together. | The mountain's height is a function of distance from its middle, and its path is wound by that same function so it climbs at 1 in 5. It still reads a little tiered from far off. | `v2/map.ts` |
| **(v2)** No streams or falls on a land that is handed to it: its rivers come only from its own erosion, and it has no water ribbon to lay along a line. | Stream courses are lines in the island's map, each bed made to run downhill all the way, a ledge held and a pool cut for a fall; the water is a ribbon of the island's own. | `v2/map.ts`, `v2/water.ts` |
| **(v2)** Its sea is drawn as a near patch and a far web, and the patch's square shows as a paler square from high ground. | Left as it is. | — |
| **(v2)** The island's ground mesh is coarser than its map (1.56 m against 1 m), so anything narrower than about 4 m cut into the map (a stream channel, a ledge) is lost when drawn; the Terrain tool's own land drawing is not used here, so this is the island's limit, but the tool offers no finer patch near the eye for a host's ground either. | Channels and benches are cut wide (2.4 m level, eased over 7.5 m), and the stream's water follows the drawn ground. | `v2/map.ts`, `v2/water.ts` |
| **(v2)** Nothing levels a path across a slope. | Every path is cut and filled level from side to side at the land's height along its middle. | `v2/map.ts` |
| **(v2)** No fresh-water shore: nothing lays a strip of sand or mud where land meets a lake or a stream, and grass runs into the water. | A shore strip in the island's map, drawn by its ground shader as pale sand and dark mud, with the grass and dry-land plants kept off it and the lake's edge shelved into a beach. | `v2/map.ts`, `v2/ground.ts` |
| **(v2)** No stream water that takes its edge from its banks: a ribbon with faded sides reads as a painted strip. | The channel is cut 1.3 m into the land and the water is a wide level sheet in it, so the banks rising through it make the edge; a separate falling sheet hangs from the lip to the pool. | `v2/map.ts`, `v2/water.ts` |
| **(v2)** No lake water: its sea shader (waves, foam, depth colour) belongs to the one sea level and cannot be put on standing water elsewhere, cut to a shore of its own. | A sheet built from the map's squares under the lake's level, with its own depth colour, wind ripples that thin with distance, and a foam line that laps as the sheet rises and falls a finger's width. | `v2/water.ts` |
| **(v2)** Nothing joins a stream to a lake: two sheets of water that overlap show a seam. | The stream's sheet stops where its water reaches the lake's level; the lake's outlet leaves over a gravel bar at lake level, and the stream starts below it. | `v2/map.ts`, `v2/water.ts` |
| **(v2)** A sheer step cannot be drawn in ground of 1.56 m squares: under a fall the ground slopes for a square each way and shows in front of a rock set at the lip. | The map's cut is a clean step at the lip's line, and the fall's rock stands 1.5 m forward of it to hide the slope, the water running on over the rock's top to its edge. | `v2/map.ts`, `v2/rock.ts`, `v2/water.ts` |
| **(v2)** No lake outline: nothing makes a natural lake shape (reaches, a point, a bay) or cuts its bed by distance from that outline, so a hand-made one comes out as a circle or as circles joined. | Three long ovals at different angles melted together, the outline pulled about by a slow noise, and the bed cut by how far inside the outline a place is. | `v2/map.ts` |
| **(v2)** No still-water ripple that does not repeat: ripples made of a few sine waves read as a tiled texture, most of all from above. | The slope of three sizes of drifting noise, each left out once it is too fine to show from that distance. | `v2/water.ts` |
| **(v2)** Nothing banks a stream: a channel cut across a slope has no bank on its downhill side, so the water's sheet shows its edge in the air there. | A levee pass: wherever the land beside the channel is lower than a bank should be it is raised to one, and the water's sheet is no wider than the banks. | `v2/map.ts`, `v2/water.ts` |
| **(v2)** Nothing carries a lake out into its outlet: with a bar at the lake's level the two are separate waters with dry ground between. | The outlet leaves over a sill 0.3 m under the lake's level, the lake's outline is carried out along it, and the stream's water starts at the lake's level and comes down with the bed. | `v2/map.ts` |
| **(v2)** No bare-earth ground pack (trodden dirt with grit and small stones): the nearest, its soil pack, is the leaf-litter floor, so a path drawn with it reads as a mat of leaves. | The path's earth is made in the island's ground shader from an even brown, the rock pack's fine grain and noise-placed pale stones. | `v2/ground.ts` |

## Foliage Generator

| Missing | What was done instead | Where |
|---|---|---|
| Plants can only be laid out on a flat disc (`createScene`, `fillBiome`). | Placement on the terrain by zone, slope, height and shore distance, with each plant set on the ground and stones tilted to the slope. | `src/flora.ts` |
| No culling or streaming for a wide land. | Grass, ferns, leaf litter and small shrubs are laid cell by cell in a ring round the walker; stones and logs are grouped by square of land and culled. | `src/flora.ts` |
| `addImpostors` only accepts the tool's own `Scene`. | A plain group that answers as a `Scene` does (`barkOf`, `stats`) is handed to it, so far trees are still the tool's impostors. | `src/flora.ts` |
| Only one mesh level between full detail and impostor when instancing. | Trees are grown at a quarter detail and swap to impostors at 64 m. | `src/flora.ts` |
| No golden grass field preset. Grass recipes are small dense tufts. | The tool's `wild-meadow`, `savanna-grass` and `meadow` were dried, recoloured and widened into thinner patches. | `src/flora.ts` |
| Rocks and boulders are well under a metre across. | Scaled up 1.5 to 6 times. | `src/flora.ts` |
| **(v2)** No Japanese black pine (on the tool's own wanted list). | Its Scots pine, darkened and made crooked; its niwaki pine on open rock and the sea stacks. | `v2/flora.ts` |
| **(v2)** No susuki / Miscanthus (on the tool's own wanted list). | Its pampas, taller, dried and paler. | `v2/flora.ts` |
| **(v2)** No Japanese cedar, zelkova, Stewartia, or a cherry in autumn leaf. | Redwood at half height; elm turned gold; none; the fruiting cherry with its fruit taken off. | `v2/flora.ts` |
| **(v2)** No leopard plant, coastal chrysanthemum, cheesewood, spindle, bush clover, knotweed, crinum, beach vitex or beach morning glory. | Marsh marigold grown large, a small gold chrysanthemum, cherry laurel, hazel; the rest left out. | `v2/flora.ts` |
| **(v2)** No hijiki, goose barnacles or soft coral that hangs from a roof; no urchin-barren ground. | Left out. | — |
| **(v2)** No tint for one copy of a tree in its forest (`createForest` takes a place, a turn and a size). | Each main tree grown two or three times in different autumn colours, at a bake and a set of textures each. | `v2/flora.ts` |
| **(v2)** A ground cannot share a land: no mask for where one ground ends and no blend between two. | Grounds used as lists of what grows together; the island's own ground and grass kept. | `v2/ground.ts`, `v2/grass.ts` |
| **(v2)** Wind takes a strength only: no direction and no gust from outside, so trees and the island's grass can lean different ways. | The island's wind sets the strength. | `v2/wind.ts` |
| **(v2)** Sea plants have no far form and no fade with distance; ground plants laid by a host have none either. | Laid in the walker's ring, out to 48 m. | `v2/flora.ts` |
| **(v2)** Pink crust is a plant on the floor, not a cover a rock can wear. | Scattered as patches. | `v2/flora.ts` |
| **(v2)** No way to stand a plant on a rock (a pine on a stack). | The stack's top is found from Crag's mesh and a pine set there. | `v2/rock.ts`, `v2/flora.ts` |
| **(v2)** `bakeGamePlant` thins its near and far forms from the recipe at full detail unless handed the grown plant, so a host that draws its near plant at lower detail gets trees that grow thicker (and bamboo that turns greener) as they are walked away from. | The grown plant is handed to the bake (`from`). | `v2/flora.ts` |
| **(v2)** Nothing lays small plants round an eye with a pixel fade. `withFade` exists, but only the forest uses it; ferns, grass clumps and sea plants laid by a host pop or grow in. | The ring gives each copy a fade attribute and uses `withFade`. | `v2/flora.ts` |
| **(v2)** A grass clump has one model at one detail: at the detail a field can afford, a plume is a few broad triangles at arm's length. | Pampas within 11 m drawn from the same recipe at detail 0.9, handed over pixel by pixel. | `v2/flora.ts` |
| **(v2)** Pines grow needle cards in fans unless `needleShoots` is set and detail is 0.6 or more. | Set on every pine, with more and smaller tufts. | `v2/flora.ts` |
| **(v2)** A bare fruiting tree's near and far forms lose the twigs the fruit hangs on. | Persimmons keep a few leaves; their levels hand over at 26, 70 and 150 m. | `v2/flora.ts` |
| **(v2)** Its pebbles are faceted, six-sided and low in detail seen close. | Replaced by Crag's cobbles. | `v2/rock.ts` |
| **(v2)** Moss on its boulders, logs and stumps is summer green by default and covers most of a stone at a low setting. | `mossColour` set to a dark olive and the amount cut. | `v2/flora.ts` |
| **(v2)** No fields that things gather in: a ground scatters each plant evenly or by its own clump, so pampas cannot stand in drifts, kelp in forests, or a reef's weed fall where Crag's reef rock is. | Seven shared fields read by both the planting and the rock. | `v2/fields.ts` |
| **(v2)** No depth rule for sea plants: nothing stops a 2 m weed being planted in 80 cm of water or in the surf. | Each kind planted only where the water is deeper than it is tall, and none in less than 2.5 m. | `v2/flora.ts` |
| **(v2)** No autumn forms of the ground plants: ferns and dwarf bamboo are summer green, and an azalea needs two settings to be out of flower. | Recoloured to bronze and straw-olive; flowers switched off. | `v2/flora.ts` |
| **(v2)** Bamboo at the detail a grove can afford is thin near the eye while its far forms are full. | Its giant bamboo grown at detail 0.85, with levels handing over at 16, 50 and 140 m. | `v2/flora.ts` |
| **(v2)** Baked bark (`barkQuality: 'baked'`) is soft on a smooth banded culm at arm's length. | Bamboo keeps the full bark material near the eye. | `v2/flora.ts` |
| **(v2)** Its mossy boulder is a smooth, even dome with no breakage: at 2 m it reads as a green lump. | Replaced in the forest by Crag boulders with a turf tint on top. | `v2/rock.ts` |
| **(v2)** Giant bamboo's `arch` had no visible effect at 0.22 against its 0.5: the culms still lean and bow, where timber bamboo stands straight. | Left as it grows. | `v2/flora.ts` |
| **(v2)** Bamboo's default greens are vivid and stand out of an autumn land; there is no weathered or grey-green culm. | Culms and leaves recoloured to a grey-olive. | `v2/flora.ts` |
| **(v2)** A host cannot tell which laid plants are hidden (under an opaque sea, say), so they are drawn all the same. | Sea plants beyond 40 m are laid only when the eye is under water. | `v2/flora.ts` |
| **(v2)** Only fungi can glow (`surface.glow`): a flower's petals cannot give off light. | The blue field's petals are given an emissive colour from outside. | `v2/flora.ts` |
| **(v2)** Bamboo is a smooth tube up close: no raised ring or sheath scar at a node, no fibre grain, soft painted bands, even at full detail. | Grown at full detail with more nodes and a stouter culm; the surface is still the tool's. | `v2/flora.ts` |
| **(v2)** No motes, spores or fireflies. | A few hundred drifting points of blue light over the mountain. | `v2/extras.ts` |
| **(v2)** No mask for where nothing may grow (a path, a lake, a clearing): a ground or a forest plants everywhere its rule allows. | The island's planting and rock both read its path and lake maps and keep off them. | `v2/flora.ts`, `v2/rock.ts` |
| **(v2)** A cedar (`leafShape: 'spur'`) below full detail draws each spur's card as a bare dark square, in the grown plant and in its game forms. | Blue Atlas cedar grown with `leafShape: 'needle'` in tufts, as the spruce is. | `v2/flora.ts` |
| **(v2)** A floating plant (water lily) has no water level to lie at: it is stood on the bed. | A `float` flag here stands it at the lake's level. | `v2/flora.ts` |
| **(v2)** Its lotus reads as paper cut-outs on stalks seen low across water (flat leaf cards tilted in the air, crude flowers). | Left out; water lilies only. | `v2/flora.ts` |
| **(v2)** Marsh plants have no rule for standing in a fringe: at an even density they choke a small lake or a stream. | Kept to the shallow margin and the bank, in clumps, at a third of the first density. | `v2/flora.ts` |

## Stone-Cliff Generator (Crag)

| Missing | What was done instead | Where |
|---|---|---|
| `stand()` places rock from Terrain's own cliff picture, which this hand-made land does not have. | Wall and knob positions are worked out from the map's cliff lines. | `src/rock.ts` |
| No instancing and no collision shapes. | Each piece is its own object (146 in all); knobs get a round obstacle, walls rely on the land's cliff behind them. | `src/rock.ts` |
| No sea stacks. | The Foliage tool's `sea-stack`, darkened. | `src/flora.ts` |
| Full builds take tens of seconds. | Built in background workers after the island is already walkable; cliffs appear about 40 seconds in. | `src/crag-worker.ts` |
| **(v2)** `standMask` stands a kit along a mask's edge. It cannot follow a drawn cliff line that has a strength, or fit a wall's height to the land behind it. | Wall places still worked out here. | `v2/rock.ts` |
| **(v2)** No layered ash-and-scoria cliff face. | Left out. | — |
| **(v2)** A columnar kit cannot be stacked in tiers. | Walls stretched upward. | `v2/rock.ts` |
| **(v2)** No stack made to carry trees (a flat top and a named place on it). | See Foliage, above. | `v2/rock.ts` |
| **(v2)** No built rock that ships: `out/` is not kept and was stale, so every piece is built in the browser on a first visit. | Built in background workers and kept in the browser. | `v2/rock.ts` |
| **(v2)** A built rock hands over no collision shape (only the GLB export carries one). | A round obstacle per rock. | `v2/rock.ts` |
| **(v2)** `standMany` draws one piece; a set of stones needs a call per stone, and its wet switch does not reach instanced copies. | The island's own `levels.ts`, as in v1. | `v2/levels.ts` |
| **(v2)** No detail near the eye: a rock wears one baked picture over its whole skin (2,048 pixels over a 12 m stack, 1,024 over a boulder) and nothing repeats over it, so from a few paces every face is a blur, more so once a copy is scaled up. | A repeating grain of pitted basalt over every rock by its place in the world, fading out by 55 m. | `v2/rocklook.ts` |
| **(v2)** `createFoot` reads each fragment's place without a copy's own matrix, so on copies drawn in one call it reads the wrong ground. | The island's own foot blend, with a wet band at the water line. | `v2/rocklook.ts` |
| **(v2)** Nothing checks a stood piece's underside against the ground round its foot: stacks, column groups and walls hung over the sea floor. | Each copy is let down until its underside is under the lowest ground round it; a wall keeps its top and is drawn out downward. | `v2/rock.ts` |
| **(v2)** Its beach, shore and sea-bed boulders are sea-worn smooth, and at 2 m read as blobs. | Its recipe with more breakage, chips and pits. | `v2/rock.ts` |
| **(v2)** `createScatter`'s cap counts stones as if they lay over its whole disc: with a mask over a tenth of the ground the banks came out a twentieth as dense as asked. | The cap set to the whole disc's count (60,000), of which about 6,500 are drawn. | `v2/rock.ts` |
| **(v2)** `dress()` of river cobbles in diabase gives a surface that does not close. | The cobble recipe itself, recoloured dark. | `v2/rock.ts` |
| **(v2)** Its baked stone ground (`createGroundMaterial`) cannot be laid into a host's own ground shader. | The banks are its scattered cobbles on the island's sand. | `v2/rock.ts` |
| **(v2)** Dark rock shines in a bright sky: its basalt mirrored the sky on its smooth faces and read as pale tan, and its lichen as orange paint. | Sky reflection on rock cut to a third, colour darkened, lichen off. | `v2/rock.ts` |
| **(v2)** A cliff kit stands as one upright row. On a land whose cliff is a steep slope and not a wall, one row either stands clear of the rim (a gap between grass and rock) or is buried at its foot. Its tiers are not for columnar rock, and `standLine`/`standMask` do not fit a row to a slope. | Two rows placed here: a foot row in the water and the kit's cap behind and above it, set into the land. | `v2/rock.ts` |
| **(v2)** No sea stack with ledges, turf and places for trees; one stack recipe gives one shape, so a coast of them is copies. | Seven shapes (stack, pinnacle, needle, crag, spires, arch, columns), each from several seeds, each copy stretched its own way; up-facing places found on the built mesh for pines and grass; a turf tint on what faces up. | `v2/rock.ts`, `v2/rocklook.ts`, `v2/flora.ts` |
| **(v2)** No volcanic cliff kits besides columnar basalt (no andesite crag, no layered ash or tuff). | Its granite kit recoloured as dark andesite and its canyon kit as ochre tuff, each along its own stretches of coast. | `v2/rock.ts`, `v2/fields.ts` |
| **(v2)** Still no collision from a stood kit (see the row above on collision shapes). | Three round obstacles along each cliff piece, so the walker cannot walk through it or off the land. | `v2/rock.ts` |
| **(v2)** A sea stack's undercut is cut at a fixed height on the piece: stood in deeper water or drawn taller, the notch stands clear of the sea and the stack reads as one rock set on another. | Undercut and water line switched off on every stack; a stack is drawn out by 1.4 times at most, then let down. | `v2/rock.ts` |
| **(v2)** Nothing dresses a low shore: its kits are for cliffs, and no rule lays platforms, ledges and boulders along a water line. | Wave-cut and rock-pool platforms at the water line, ledge outcrops up the bank, boulder heaps and a line of boulders, placed here by two fields along the coast. | `v2/rock.ts`, `v2/fields.ts` |
| **(v2)** The walker cannot stand on its rock: a build hands over no collision shape, and nothing gives the height of the rock's top at a place. | Every copy's third level of detail is drawn into a grid of top heights, half a metre a cell, which the walker stands on. Overhangs and arches are solid under their tops. | `v2/rock.ts` |
| **(v2)** No stepping stones or causeway: nothing stands column tops along a line at set heights above water. | Column groups placed along a line here, each stretched from the sea floor to its own top. | `v2/rock.ts` |
| **(v2)** Rock tops are full of traps for a walker: gaps between column tops, and pools with steep sides, that a jump cannot clear. | A walker who pushes at a ledge for most of a second climbs it (up to 2.6 m); R returns to the start. | `v2/player.ts` |
| **(v2)** Its waterfall step is a rock only: nothing says where its lip and its foot are, or which way its face looks, for a host to put water on it. | Read from the built piece's box (its face is its +z side at z = 0) and set just behind the falling water. | `v2/rock.ts` |
| **(v2)** Its waterfall step has an overhanging nose at the top of its face, with nothing to say how far out the water must fall to clear it. | The falling sheet is set 1.25 m out from the lip. | `v2/water.ts` |
| **(v2)** No spring: no rock made for water to come out from under. | A gneiss crag stood at the stream's head with the water's sheet starting as a point under its foot. | `v2/rock.ts` |
| **(v2)** Nothing gives a fall its throw: water dropped straight from the lip passes behind the rock's nose. | The falling sheet leaves the rock's edge and is carried outward as it falls (by the root of the drop), 2.6 m out at the pool. | `v2/water.ts` |
| **(v2)** No fresh water as one surface: no tool takes a lake's outline and streams' courses and gives one sheet of water whose level varies from place to place, so a host that builds each as its own sheet has a seam at every join (spring to stream, stream to lake, lake to outlet, lip to fall). | One water-level field on the map's grid, filled from the lake and from each stream's nearest point, drawn as one mesh that ends only where the drawn ground rises through it; one more for the water below the fall. | `v2/water.ts` |
| **(v2)** Nothing reports the ground *as drawn*: Terrain's mesh is coarser (1.56 m) than the height map (1 m), so water set against the map floats over or cuts into the ground that is shown. | The water's edge and depth are taken from the drawn ground's own height, not the map's. | `v2/water.ts` |
| **(v2)** No check for a water surface: nothing finds steps in level between neighbouring points, or edges that end in the open. | A count of triangles whose corners differ by more than 12 cm, run by hand in the page. | - |
| **(v2)** Nothing says which ground is under or beside water: a pool wider than its stream has no mask, so grass and plants grow in it. | The spring's pool and the fall's pool are marked as water on the map, so the stream's bed, strand and no-grass rules cover them. | `v2/map.ts` |
| **(v2)** Nothing narrows a stream's water to the notch it leaves by at a fall: at channel width it hangs in the air beside the fall's rock. | The water's reach closes to 1.7 m over the last 9 m before the lip and stops at the lip's line outside the notch. | `v2/water.ts` |
| **(v2)** Crag has river rock (cut bank, ledge outcrop, gorge wall, mid-stream and river boulders) but nothing stands it along a course: no placer that takes a stream's line, bed and bank heights and sets faces on the banks looking at the water. | Sites picked along both streams here (a face on one bank, often a ledge on the other, 10 to 19 m apart), each scaled so its foot is in the bed and its top at the bank; gorge walls down both sides of the ravine below the fall; two more crags at the spring. | `v2/rock.ts` |
| **(v2)** A Crag face does not say which way it looks or where its face plane is; the host reads it from the bounds and assumes +z. | Assumed, as for the waterfall step. | `v2/rock.ts` |
| **(v2)** No fresh-water bed rock: nothing made for a lake's floor. | Crag's seabed boulders and reef rock, in the drowned grey, on the lake's deep bed. | `v2/rock.ts` |
| **(v2)** Water has one level everywhere (the sea's): nothing gives the water's level at a place, so a walker cannot swim or dive in a lake above the sea, and the underwater view does not come on there. | A `waterAt(x, z)` for the world (the lake's level inside its outline, the sea's elsewhere), read by the walker and by the underwater view; the lake's middle cut to 7 m deep. | `v2/main.ts`, `v2/player.ts`, `v2/underwater.ts`, `v2/map.ts` |
| **(v2)** Crag builds one rock a recipe: nothing asks for a set of different rocks of a kind (several seeds, sizes) to stand along a bank without repeats. | Each place has several recipes, some built twice from different seeds, and the sites take them in turn: five for high banks, seven for low banks, eight for the ravine, four different crags at the spring. | `v2/rock.ts` |
| **(v2)** Crag's waterfall step does not say where its top is under the water's path: its bounds give its highest point, not the level the stream crosses at, so set by the bounds the water hung over a gap. | The step's height is set from its own top within the notch (read from its mesh), a hand under the water. | `v2/rock.ts` |
| **(v2)** No waterfall as a whole: nothing takes a lip, a drop and a pool and gives the headwall, the bowl of cliffs round the pool, the rim crags and rock underfoot. | A ring of walls placed here (headwall out from the step's ends, both sides of the ravine, a second row set back above, walls on the shoulders by the lip, crags on the rim, faces along the stream above), and the ground's own splat made rock in the bowl and ravine. | `v2/rock.ts`, `v2/ground.ts` |
| **(v2)** No falling water with body, and no mist or spray, in any tool. | Two sheets a fall (one behind the other), each with a flat run on the rock, a crest and a throw; 110 soft puffs of mist a fall (thrown up at the foot, hanging down the drop, drifting off the crest). | `v2/water.ts` |
| **(v2)** Foliage has fresh-water plants (hornwort, water-milfoil, pondweed) but no lake-bed planting: nothing knows a lake's depth. | A depth-of-lake field for the planting; hornwort, milfoil and tall pondweed in patches on the deep bed, lilies and short pondweed kept to the shallows. | `v2/flora.ts` |
| **(v2)** The underwater view and the ground's underwater light know only the sea: a lake's bed was black. | The lake gets more scattered light and thinner water, and the ground's ripples of light play on the lake's bed too. | `v2/underwater.ts`, `v2/ground.ts` |
| **(v2)** Post-processing drew every full-screen pass at four samples a pixel (three's composer copies its anti-aliased target for all passes). | The scene is drawn once into its own anti-aliased picture; the passes after it use plain ones. | `v2/look.ts` |

## Texture Studio (Natural Textures)

| Missing | What was done instead | Where |
|---|---|---|
| No terrain blending between materials, no triplanar mapping, and its live materials are made for one object seen close. | The ground's grain is the Terrain tool's ground packs, which are baked from this engine's presets (`straw`, `forest-floor`, `sand`, `basalt`); the blending is done here. The live materials are used where they fit: the walker's cloak (`felt`) and boots (`suede`). | `src/ground.ts`, `src/dress.ts` |
| No exported map sets on disk, and no black sand, cliff or golden meadow preset. | Black sand is the Terrain tool's sand pack under a dark colour. | `src/land.ts` |
| **(v2)** Nothing new since v1: still no black sand, cobble, scoria, moss-on-stone or gold leaf-litter preset, and no terrain blending. | As v1. | `v2/ground.ts` |

## Not in any tool

| Missing | What was done instead | Where |
|---|---|---|
| A wind that rises and falls. The Foliage tool sways a plant at a strength it is given; nothing says how a breeze swells, gusts and dies. | One wind for the island: it swells and drops over half a minute, gusts within that, and is different each visit. The trees and grass sway by it, and in a gust streaks of sand blow along the beaches. | `src/wind.ts`, `src/sandblow.ts`, `src/grass.ts` |
| A player character. | A plain cloaked figure made of capsules, with a walk swing. | `src/player.ts` |
| Water seen from below, and swimming under it. | C dives and surfaces. Under the sea the haze becomes thick blue-green water, the sky and the Terrain tool's sea surface are put away, and the surface is drawn from beneath (bright where the sky shows through, rippling); the bed is paler with ripples of light moving over it. | `src/underwater.ts`, `src/player.ts`, `src/ground.ts` |
| Buildings, ruins and statues. | Left out, as agreed. | — |

The third island (WebGPU, `v3/`) has its own list: [MISSING-V3.md](MISSING-V3.md).
The fourth (a new island made the WebGPU tools' own way, `v4/`): [MISSING-V4.md](MISSING-V4.md).
