# Island v2 (Japan): what the tools gave, and what was still missing

The second island is the first one's land, colours and black sand, rebuilt as a volcanic island off Japan in late
autumn (the brief is [JAPAN-RESEARCH.md](JAPAN-RESEARCH.md)). It lives in `v2/`; the first island is untouched in
`src/`. Nothing in the tools' own folders was changed.

The first island's list is [MISSING.md](MISSING.md). This file says what changed between the two.

## Measured

Frames drawn back to back with `game.bench()`, at 1280 × 960, on this machine.

| Place | v1 | v2 |
|---|---|---|
| Forest | 15 to 17 ms | 15 ms |
| Beach / plains | 7 to 11 ms | 9.5 to 10 ms |
| Cliffs, hill, orchard | 7 to 10 ms | 11.5 to 13.5 ms |
| Under the sea | not measured | 10 ms |
| Load, rock already kept | about 70 s | about 45 s |

Not measured: the first visit's rock build (20 pieces, in the background after the island is walkable), and
anything on a slower machine. Not checked in motion: sway, hand-overs between tree levels, the surge of sea plants.

(These are after the first round of fixes on 2026-11-30, which pushed small plants out from 48 m to 85 m, built every
rock at full detail and added the reef, kelp forest and seagrass. Before it the forest was 11 ms and the load 70 s.)

(The figures above are after the second round, the same day: a grain and a foot on every rock, Crag's cobble scatter
on the stone banks, game forms thinned from the plant drawn near, small plants out to 95 to 120 m. The load fell because
the game forms are no longer baked from each recipe at full detail. At 1220 × 884.)

## What the tools now do that v1 had to build

| In v1, built here | In v2, the tool's own | Result |
|---|---|---|
| A cheap bark for trunks past 11 m, because the Foliage bark cost two thirds of a forest frame | Foliage's baked bark (`barkQuality: 'baked'`, `prepareGameBark`) on every trunk | The hand-made plain bark and its drawn birch marks are gone |
| A tenth-detail regrow as a middle tree model | Foliage's game forms (`bakeGamePlant`): the tree's own leaves thinned to a budget, near and far | Three real levels and an impostor for every tree and shrub |
| `levels.ts` choosing a level for each tree each frame, with a dithered fade and off-screen shadows | Foliage's forest (`createForest`, `impostorLevel`) | Trees are no longer drawn by island code. 3,000 trees and shrubs, 11 ms in the forest |
| Foliage's small stones scaled up as boulders, sea stacks and basalt columns | Crag's own: sea stack, skerry, aa lava, basalt column group, beach and shore boulders (with tide marks), sea-bed boulders, drowned columns, pillow lava mound, swim-through arch | All the island's rock is Crag's, at Crag's sizes. 870 loose and standing rocks and 100 wall pieces |
| Nothing grew under water | Foliage's aquatic plants: gulfweed, sugar kelp, oarweed, giant kelp, coralline crust, urchins, starfish, anemones, tree coral, sea fans, sea lettuce, eelgrass | A planted sea floor. They sway to and fro on the tool's own surge, with no code here |
| One build at a time per rock piece | Crag's `detail: 0.5` build, queued a few at a time | Twenty pieces build in the background without stalling the page |

## Still missing, and what stands in

### Foliage Generator

| Missing | What stands in | Where |
|---|---|---|
| **Japanese black pine.** The tool's own notes list it as wanted. | Its Scots pine, darkened, shortened and made more crooked; and its niwaki "cloud pine" on open rock and on the sea stacks. | `v2/flora.ts` |
| **Susuki (Miscanthus).** Also on the tool's wanted list. | Its pampas grass, taller, dried and paler, as plumed clumps over the gold field. | `v2/flora.ts` |
| Japanese cedar (cryptomeria) | Its redwood, at half height with a narrower trunk and a quieter bark, in one stand in the forest. | `v2/flora.ts` |
| Zelkova | Its elm (a cousin), turned gold. | `v2/flora.ts` |
| Ōshima cherry in autumn leaf | Its fruiting cherry with the fruit taken off, taller, dark-barked, in orange leaf. | `v2/flora.ts` |
| Leopard plant (tsuwabuki) and coastal chrysanthemum (iso-giku) | Its marsh marigold grown large; its chrysanthemum made small and gold. | `v2/flora.ts` |
| Cheesewood, spindle (the wind-clipped shore shrubs), bush clover | Its cherry laurel kept low; its hazel in yellow leaf. | `v2/flora.ts` |
| Stewartia, knotweed, crinum, beach vitex, hijiki, goose barnacles | Left out. | — |
| **A tint for one copy of a tree.** The forest takes a place, a turn and a size for each tree, nothing else. The look reference needs hue to vary tree by tree. | Each main tree is grown two or three times over in different autumn colours and stood as separate kinds. It costs a bake and a set of textures per colour. | `v2/flora.ts` |
| **Several grounds on one land.** A ground is one floor, one grass and one list of plants; there is no mask saying where one ground ends and the next begins, and no blend between two. | The grounds were read for what belongs together (gold-leaf-wood, silver-grass-plain, black-sand-beach, kelp-floor, persimmon-orchard), and their plants placed by the island's own zones. The island's own ground shader and grass field are kept. | `v2/flora.ts`, `v2/ground.ts`, `v2/grass.ts` |
| A wind with a direction and a strength given from outside. The tool's wind wanders by itself. | The island's wind sets the strength only; trees and grass can lean different ways. | `v2/wind.ts` |
| Sea plants that fade with distance, or a far form for them. | Laid in the walker's ring like ferns, out to 48 m. | `v2/flora.ts` |
| Pink crust as a cover on a rock. It is a plant that lies on the floor. | Scattered on the sea bed as patches. Crag's own coralline cover is on its sea rocks. | `v2/flora.ts` |

| **Fields that things gather in.** A ground scatters each plant evenly or by its own clump; nothing lets pampas stand in drifts, kelp in forests, or a reef's weed fall where Crag's reef rock is. | Seven shared fields (stone banks, pampas drifts, dwarf-bamboo carpets, fern patches, reef, kelp forest, seagrass meadow) read by both the planting and the rock. | `v2/fields.ts` |
| **Game forms that match the plant drawn near.** `bakeGamePlant` thins its near and far forms from the recipe at full detail unless handed the grown plant; the island draws its near plant at a third of that, so every tree grew thicker and the bamboo greener as it was walked away from. | The grown plant itself is handed to the bake (`from`), so all levels come from the same leaves. | `v2/flora.ts` |
| A pixel fade for plants that are not in its forest (ferns, grass clumps, sea plants laid round the walker). Its `withFade` is there, but nothing lays small plants round an eye. | The ring gives each copy a fade and uses `withFade`; before this they grew from nothing. | `v2/flora.ts` |
| A near model for small plants. A grass clump has one model at one detail; at the detail a field can afford, a plume is a few broad triangles at arm's length. | Pampas within 11 m is drawn from the same recipe at detail 0.9, handed over pixel by pixel. | `v2/flora.ts` |
| Pines whose default is needles. Its pines grow needle cards in fans unless `needleShoots` is set and detail is 0.6 or more. | Set on every pine, with more and smaller tufts. | `v2/flora.ts` |
| A depth rule for sea plants: nothing stops a 2 m weed being planted in 80 cm of water, or in the surf. | Each kind is planted only where the water is deeper than it is tall, and none above 2.5 m of depth. | `v2/flora.ts` |
| Autumn forms of the ground plants: its ferns, moss and dwarf bamboo are summer green, and its azalea cannot be had out of flower without two settings. | Recoloured here to bronze and straw-olive; flowers switched off. | `v2/flora.ts` |

### Stone-Cliff Generator (Crag)

| Missing | What stands in | Where |
|---|---|---|
| Standing a cliff kit along a drawn line that has a strength. `standMask` stands a kit along a mask's edge; this island's cliffs are lines with a share, and a wall's height follows the land behind. | Wall places are worked out here, as in v1. | `v2/rock.ts` |
| A layered ash-and-scoria cliff face. | Left out. | — |
| Tiers on columnar rock (the kit's rows cannot stack for basalt). | Walls are stretched upward instead. | `v2/rock.ts` |
| A stack made to carry trees: a flat top, and a place to stand them. | The top over a stack's middle is found from its built mesh and a pine set there. | `v2/rock.ts`, `v2/flora.ts` |
| Prebuilt rock that ships. Its `out/` folder is not kept in the repository and was stale. | Built in the browser on the first visit and kept there. | `v2/rock.ts` |
| Rock that sits in a bright sky without shining. Its dark basalt mirrored the sky on its smooth faces and read as pale, blurred tan stone; its lichen read as orange paint. | Sky reflection on rock cut to a fifth, colour darkened, lichen off. | `v2/rock.ts` |
| **Detail near the eye.** A rock wears one baked picture over its whole skin (2,048 pixels over a 12 m stack, 1,024 over a boulder), and nothing repeats over it, so from a few paces every face is a blur, more so once a copy is scaled up. | A repeating grain of pitted basalt laid over every rock by its place in the world, in colour, roughness and relief, fading out by 55 m. | `v2/rocklook.ts` |
| A foot blend that works on copies drawn in one call. `createFoot` reads each fragment's place without the copy's own matrix, so under `standMany` (or any instanced draw) it reads the wrong ground. | The island's own blend, in the same shader as the grain, with a wet band at the water line. | `v2/rocklook.ts` |
| Standing that cannot leave a rock in the air: nothing checks a piece's underside against the ground round its foot. Stacks, column groups and walls hung over the sea floor. | Each copy is let down until its underside is under the lowest ground round it; a wall keeps its top and is drawn out downward. | `v2/rock.ts` |
| Beach boulders that are not smooth. Its sea-worn boulders have almost no relief, and at 2 m read as blobs. | Its own recipe with more breakage, chips and pits. | `v2/rock.ts` |
| A scatter's cap that knows its mask. `createScatter` thins stones as if they lay over its whole disc; with a mask over a tenth of the ground the banks came out a twentieth as dense as asked. | The cap is set to the whole disc's count (60,000), of which about 6,500 are drawn. | `v2/rock.ts` |
| Small stones in another rock: `dress()` of river cobbles in diabase gives a surface that does not close. | The cobble recipe itself, recoloured dark. | `v2/rock.ts` |
| Collision for the walker from the rock's own shape (the export has it; the build does not hand it over). | A round obstacle per rock. | `v2/rock.ts` |

### Round four (2026-11-30): cliffs, stacks, sea, bamboo

| Missing | What stands in | Where |
|---|---|---|
| A cliff kit stands as one upright row. On a land whose cliff is a steep slope and not a wall, one row either stands clear of the rim (a gap between grass and rock) or is buried at its foot. Its tiers are not for columnar rock, and `standLine`/`standMask` do not fit a row to a slope. | Two rows placed here: a foot row in the water and the kit's cap behind and above it, set into the land. | `v2/rock.ts` |
| No sea stack with ledges, turf and places for trees; one stack recipe gives one shape, so a coast of them is copies. | Seven shapes (stack, pinnacle, needle, crag, spires, arch, columns), each from several seeds, each copy stretched its own way; up-facing places found on the built mesh for pines and grass; a turf tint on what faces up. | `v2/rock.ts`, `v2/rocklook.ts`, `v2/flora.ts` |
| No volcanic cliff kits besides columnar basalt (no andesite crag, no layered ash or tuff). | Its granite kit recoloured as dark andesite and its canyon kit as ochre tuff, each along its own stretches of coast. | `v2/rock.ts`, `v2/fields.ts` |
| Still no collision from a stood kit (see the row above on collision shapes). | Three round obstacles along each cliff piece, so the walker cannot walk through it or off the land. | `v2/rock.ts` |
| The sea is equally clear at any distance: from the shore the sea floor shows out to the land's edge, and with it the edge and whatever a host is still laying under water. | Its shader changed so the water closes over between 14 and 46 m from an eye above it. | `v2/sea.ts` |
| Bamboo at the detail a grove can afford is thin near the eye while its far forms are full. | Its giant bamboo grown at detail 0.85, with levels handing over at 16, 50 and 140 m. | `v2/flora.ts` |

### Round five (2026-11-30): stacks, low shores, sea floor, bamboo

| Missing | What stands in | Where |
|---|---|---|
| A sea stack's undercut is cut at a fixed height on the piece: stood in deeper water or drawn taller, the notch stands clear of the sea and the stack reads as one rock set on another. | Undercut and water line switched off on every stack; a stack is drawn out by 1.4 times at most, then let down. | `v2/rock.ts` |
| Nothing dresses a low shore: its kits are for cliffs, and no rule lays platforms, ledges and boulders along a water line. | Wave-cut and rock-pool platforms at the water line, ledge outcrops up the bank, boulder heaps and a line of boulders, placed here by two fields along the coast. | `v2/rock.ts`, `v2/fields.ts` |
| Baked bark (`barkQuality: 'baked'`) is soft on a smooth banded culm at arm's length. | Bamboo keeps the full bark material near the eye. | `v2/flora.ts` |

Also this round: the reef, kelp and seagrass fields cover about half the sea floor each and their plants and rock are about twice as thick; sea plants beyond 40 m are laid only when the eye is under water. Measured after it: coast 12.3 ms, low shore 11.6 ms, forest 14.5 ms, under the sea 10.8 ms.

### Round six (2026-11-30): standing on rock, a lake, paths, the blue mountain

Added to the drawing at the owner's word: a fresh-water lake in the plains, dirt paths over the main island, and a mountain island to the south-west (86 m, a path wound up it, blue Atlas cedar, blue spruce and juniper, a field of glowing blue flowers on its shelf, standing stones), reached by a causeway of basalt column tops. Measured after it: flower field 11.4 ms, lake 12 ms, forest 14.9 ms.

| Missing | What stands in | Where |
|---|---|---|
| No standing water above the sea without a river to fill it: a lake cannot simply be put at a level. | The lake's bowl is cut into the map here and its water is a sheet of the island's own, wading depth only (the walker's swimming knows one water level). | `v2/map.ts`, `v2/water.ts` |
| No paths: no trodden-earth layer along a line, and nothing that cuts a path into a slope as a bench. | Paths are lines in the island's map, drawn by its ground shader, cleared of grass and plants; the mountain's path is cut level into the slope at a grade of 1 in 5. | `v2/map.ts`, `v2/ground.ts` |
| Only fungi can glow (`surface.glow`): a flower's petals cannot give off light. | The blue field's petals are given an emissive colour from outside. | `v2/flora.ts` |
| Bamboo is a smooth tube up close: no raised ring or sheath scar at a node, no fibre grain, soft painted bands, even at full detail. | Grown at full detail with more nodes and a stouter culm; the surface is still the tool's. | `v2/flora.ts` |
| No motes, spores or fireflies. | A few hundred drifting points of blue light over the mountain. | `v2/extras.ts` |
| The walker cannot stand on its rock: a build hands over no collision shape, and nothing gives the height of the rock's top at a place. | Every copy's third level of detail is drawn into a grid of top heights, half a metre a cell, which the walker stands on. Overhangs and arches are solid under their tops. | `v2/rock.ts` |
| No stepping stones or causeway: nothing stands column tops along a line at set heights above water. | Column groups placed along a line here, each stretched from the sea floor to its own top. | `v2/rock.ts` |

### Round seven (2026-11-30): a larger mountain joined to the island, a bigger lake, streams

The mountain is now part of the main island at its south-west point (the causeway is gone): 122 m across its radius, a ramp and three broad shelves (flower field, cedar grove, high meadow) with crag between, a path wound up it and a path round each shelf. The lake is 38 m in radius with lilies, lotus, reeds, cattails, rushes and flag iris. Two streams: hill to lake with a 6.4 m fall, and lake to the west sea. Paths, their verges, the lake and the streams are kept clear of trees, rock, grass and dry-land plants. Measured: flower field 13.5 ms, cedar grove 10.4 ms, lake 11.5 ms, forest 15.4 ms.

| Missing | What stands in | Where |
|---|---|---|
| No streams or falls on a land that is handed to it: its rivers come only from its own erosion, and it has no water ribbon to lay along a line. | Stream courses are lines in the island's map, each bed made to run downhill all the way, a ledge held and a pool cut for a fall; the water is a ribbon of the island's own. | `v2/map.ts`, `v2/water.ts` |
| Its sea is drawn as a near patch and a far web, and the patch's square shows as a paler square from high ground. | Left as it is. | — |
| A cedar (`leafShape: 'spur'`) below full detail draws each spur's card as a bare dark square, in the grown plant and in its game forms. | Blue Atlas cedar grown with `leafShape: 'needle'` in tufts, as the spruce is. | `v2/flora.ts` |
| A floating plant (water lily) has no water level to lie at: it is stood on the bed. | A `float` flag here stands it at the lake's level. | `v2/flora.ts` |
| Rock tops are full of traps for a walker: gaps between column tops, and pools with steep sides, that a jump cannot clear. | A walker who pushes at a ledge for most of a second climbs it (up to 2.6 m); R returns to the start. | `v2/player.ts` |

### Round eight (2026-11-30): the mount as a wooded hill, level paths, a rebuilt stream and fall

The blue mountain is now the Gold Mount: a rounded hill 36 to 39 m high in the island's own forest, nowhere too steep to walk, with one path to a summit clearing where the blue flowers, a few blue Atlas cedars and the motes are kept. Paths are level from side to side. The hill stream starts at a spring among boulders, drops 5.5 m over Crag's waterfall step into a pool, and runs on in a ravine; the lake has open water with a fringe of reeds. Measured: mount 14.7 ms, lake 10.4 ms, forest 14.3 ms, a path 9.8 ms.

| Missing | What stands in | Where |
|---|---|---|
| The island's ground mesh is coarser than its map (1.56 m against 1 m), so anything narrower than about 4 m cut into the map (a stream channel, a ledge) is lost when drawn; the Terrain tool's own land drawing is not used here, so this is the island's limit, but the tool offers no finer patch near the eye for a host's ground either. | Channels and benches are cut wide (2.4 m level, eased over 7.5 m), and the stream's water follows the drawn ground. | `v2/map.ts`, `v2/water.ts` |
| Nothing levels a path across a slope. | Every path is cut and filled level from side to side at the land's height along its middle. | `v2/map.ts` |
| Its lotus reads as paper cut-outs on stalks seen low across water (flat leaf cards tilted in the air, crude flowers). | Left out; water lilies only. | `v2/flora.ts` |
| Marsh plants have no rule for standing in a fringe: at an even density they choke a small lake or a stream. | Kept to the shallow margin and the bank, in clumps, at a third of the first density. | `v2/flora.ts` |
| Its waterfall step is a rock only: nothing says where its lip and its foot are, or which way its face looks, for a host to put water on it. | Read from the built piece's box (its face is its +z side at z = 0) and set just behind the falling water. | `v2/rock.ts` |

### Round nine (2026-11-30): fresh-water shores, a stream in a channel, a fall that holds together

Measured: stream 11.3 ms, fall 11.2 ms, lake 10.9 ms, forest 15 ms.

| Missing | What stands in | Where |
|---|---|---|
| No fresh-water shore: nothing lays a strip of sand or mud where land meets a lake or a stream, and grass runs into the water. | A shore strip in the island's map, drawn by its ground shader as pale sand and dark mud, with the grass and dry-land plants kept off it and the lake's edge shelved into a beach. | `v2/map.ts`, `v2/ground.ts` |
| No stream water that takes its edge from its banks: a ribbon with faded sides reads as a painted strip. | The channel is cut 1.3 m into the land and the water is a wide level sheet in it, so the banks rising through it make the edge; a separate falling sheet hangs from the lip to the pool. | `v2/map.ts`, `v2/water.ts` |
| Its waterfall step has an overhanging nose at the top of its face, with nothing to say how far out the water must fall to clear it. | The falling sheet is set 1.25 m out from the lip. | `v2/water.ts` |

### Round ten (2026-11-30): the lake's water and shape, the fall and the spring rebuilt

| Missing | What stands in | Where |
|---|---|---|
| No lake water: its sea shader (waves, foam, depth colour) belongs to the one sea level and cannot be put on standing water elsewhere, cut to a shore of its own. | A sheet built from the map's squares under the lake's level, with its own depth colour, wind ripples that thin with distance, and a foam line that laps as the sheet rises and falls a finger's width. | `v2/water.ts` |
| Nothing joins a stream to a lake: two sheets of water that overlap show a seam. | The stream's sheet stops where its water reaches the lake's level; the lake's outlet leaves over a gravel bar at lake level, and the stream starts below it. | `v2/map.ts`, `v2/water.ts` |
| A sheer step cannot be drawn in ground of 1.56 m squares: under a fall the ground slopes for a square each way and shows in front of a rock set at the lip. | The map's cut is a clean step at the lip's line, and the fall's rock stands 1.5 m forward of it to hide the slope, the water running on over the rock's top to its edge. | `v2/map.ts`, `v2/rock.ts`, `v2/water.ts` |
| No spring: no rock made for water to come out from under. | A gneiss crag stood at the stream's head with the water's sheet starting as a point under its foot. | `v2/rock.ts` |

### Round eleven (2026-11-30): the lake's outline and ripples, the fall's throw

| Missing | What stands in | Where |
|---|---|---|
| No lake outline: nothing makes a natural lake shape (reaches, a point, a bay) or cuts its bed by distance from that outline, so a hand-made one comes out as a circle or as circles joined. | Three long ovals at different angles melted together, the outline pulled about by a slow noise, and the bed cut by how far inside the outline a place is. | `v2/map.ts` |
| No still-water ripple that does not repeat: ripples made of a few sine waves read as a tiled texture, most of all from above. | The slope of three sizes of drifting noise, each left out once it is too fine to show from that distance. | `v2/water.ts` |
| Nothing gives a fall its throw: water dropped straight from the lip passes behind the rock's nose. | The falling sheet leaves the rock's edge and is carried outward as it falls (by the root of the drop), 2.6 m out at the pool. | `v2/water.ts` |

### Round twelve (2026-11-30): banks for the streams, the lake and its outlet as one water

| Missing | What stands in | Where |
|---|---|---|
| Nothing banks a stream: a channel cut across a slope has no bank on its downhill side, so the water's sheet shows its edge in the air there. | A levee pass: wherever the land beside the channel is lower than a bank should be it is raised to one, and the water's sheet is no wider than the banks. | `v2/map.ts`, `v2/water.ts` |
| Nothing carries a lake out into its outlet: with a bar at the lake's level the two are separate waters with dry ground between. | The outlet leaves over a sill 0.3 m under the lake's level, the lake's outline is carried out along it, and the stream's water starts at the lake's level and comes down with the bed. | `v2/map.ts` |

### Round thirteen (2026-11-30): fresh water as one surface

The lake, both streams and the spring were separate sheets that had to meet; every join showed (straight edges over the sand, a step where the lake met its outlet, rectangular ends). They are now one surface.

| Missing from the tools | What stands in | Where |
|---|---|---|
| One fresh-water surface with a level that varies by place, made from a lake's outline and streams' courses (Terrain has a sea at one level only). | A level field on the map's grid, one mesh above the fall and one below; the fall hangs from the upper one's edge. | `v2/water.ts` |
| The height of the ground as drawn, to set water against (the mesh is coarser than the map). | The drawn ground's height is read for every water point. | `v2/water.ts` |
| A check that a water surface has no steps or open edges. | Counted by hand: no triangle in either mesh spans more than 22 cm, and those are on the outlet's slope. | - |

### Round fourteen (2026-11-30): the last water seam, bare pools

The stream below the fall was still a mesh of its own and ran into the lake as a second sheet; it is now part of the lake's mesh, and only the water above the lip is separate. Grass grew under the spring's pool and the fall's pool.

| Missing from the tools | What stands in | Where |
|---|---|---|
| A mask of what is under and beside fresh water, pools included, for ground and planting to read. | The two pools are marked as water on the map; bed, strand and no-grass follow. | `v2/map.ts` |
| A stream's water narrowed to its notch at a fall. | The reach closes over the last 9 m and stops at the lip's line. | `v2/water.ts` |

### Round fifteen (2026-11-30): rock along the streams, a lake to dive in

Crag's own river rock now stands along both streams, down the ravine below the fall and round the spring; the lake's middle is 7 m deep and can be swum and dived in like the sea.

| Missing from the tools | What stands in | Where |
|---|---|---|
| A placer for rock along a stream's course (bank faces, ledges, gorge walls) from its line, bed and bank heights. | Sites chosen here and each rock scaled between bed and bank. | `v2/rock.ts` |
| Which way a Crag face looks, and where its face plane is. | Read from the bounds, +z assumed. | `v2/rock.ts` |
| Rock for a fresh-water bed. | Seabed boulders and reef rock on the lake's floor. | `v2/rock.ts` |
| The water's level by place (a lake above the sea), for swimming, diving and the view from under water. | `waterAt(x, z)` on the world. | `v2/main.ts`, `v2/player.ts`, `v2/underwater.ts` |

### Round sixteen (2026-11-30): varied stream rock, a lake deep all over, weed on its bed, cheaper finish

| Missing from the tools | What stands in | Where |
|---|---|---|
| A set of different rocks of one kind for a bank (seeds, sizes), so none repeats. | Twenty recipe-and-seed variants shared out in turn along banks and ravine; four different crags at the spring. | `v2/rock.ts` |
| Lake-bed planting by depth. | Hornwort, water-milfoil and pondweed on the deep bed from a depth field. | `v2/flora.ts` |
| An underwater view and bed light for water that is not the sea. | More scattered light, thinner water and the bed's ripples of light in the lake. | `v2/underwater.ts`, `v2/ground.ts` |
| A way to measure a frame that does not pin to the screen's refresh. | `game.gpu(n)`, from the graphics card's timer. | `v2/main.ts` |

### Round seventeen (2026-11-30): the waterfall reworked

| Missing from the tools | What stands in | Where |
|---|---|---|
| Where a waterfall step's top lies under the water's path. | Read from the step's mesh in the notch; the rock is scaled so its top is a hand under the water. | `v2/rock.ts` |
| A waterfall as one thing: headwall, bowl, rim, rock underfoot. | A ring of walls and crags placed by hand-written stations; the ground made rock there. | `v2/rock.ts`, `v2/ground.ts` |
| Falling water with body; mist and spray. | Two sheets with a crest and a throw; soft puffs of mist. | `v2/water.ts` |

### Terrain (World Builder)

| Missing | What stands in | Where |
|---|---|---|
| Still no way to give it a drawn map, a heightmap or a mask. | The same hand-traced map and hand-made `TerrainData` as v1. | `v2/map.ts`, `v2/land.ts` |
| A sea seen from below, a water depth, a sea-floor kind. Crag has written this up as an ask; Terrain has not done it. | The island's own underwater view, now clearer and bluer. | `v2/underwater.ts` |
| Settings for the shallows' colour and clearness, and foam with some tone. The shallows are a pale half-opaque turquoise, milky over black sand; foam is one flat white. | Three lines of its sea shader are changed after it is put together (darker, clearer shallows; foam with holes and a grey-green in them). This breaks if the tool's shader text changes, and says so in the console. | `v2/sea.ts` |
| Black sand, shingle, scoria and leaf-litter ground packs. Crag has such grounds, but Terrain cannot take them as packs. | Black sand is still the sand pack under a dark colour. | `v2/land.ts` |

### Natural Textures

Unchanged since v1, and used the same way (the walker's cloak and boots).

## Not built yet from the brief

- An urchin barren.
- Soft coral hung under the arch; it is scattered on the reef instead.
- A sea that darkens with depth seen from above.
- Crag's baked shingle ground under the stone banks (`createGroundMaterial`): the banks are its scattered cobbles on the island's sand, since the island's ground is one shader of its own.
- Moss as a cover on forest stones beyond the tool's own mossy boulder.
- A drift line of bamboo poles and pumice.
