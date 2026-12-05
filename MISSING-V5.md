# Island v5 (WebGPU gold): matching the WebGL island first, then adding to it

The fifth island is the third (`v3/`, the Japanese island on WebGPU) carried on in `v5/`, to find out whether the
WebGPU route can match the WebGL island (`v2/`) and then go past it with traced light, reflections and a second sky.
`src/`, `v2/`, `v3/` and `v4/` are untouched, and nothing in the tools' folders was changed.

Earlier lists: [MISSING.md](MISSING.md), [MISSING-V2.md](MISSING-V2.md), [MISSING-V3.md](MISSING-V3.md),
[MISSING-V4.md](MISSING-V4.md).

**Where this stands (2026-12-02): all seven steps are done or settled.** The owner has walked it twice; what those
walks found and what was changed is in the next three sections, the newest first.

- Island 5 matches island 2 at the six spots with the additions off (`?trace=0&mirror=0&shade=0`).
- Three additions are on by default, each with a key and an address option: sun shadow traced across the whole island
  (T, `?trace=0`); the land mirrored in the sea, the lake, the streams and the wet sand (M, `?mirror=0`); contact
  shade (B, `?shade=0`).
- Bounced light was tried and dropped (step 5). The second, blue sky was written and taken out at the owner's word
  (step 6).
- With everything on, the graphics card takes 4.7 to 7.9 ms a frame at the six spots, against a target of 16
  (step 7). **Every frame time written before step 7, here and in MISSING-V3.md, was several times too large**: three's
  timer was adding overlapping passes together. Step 7 says how that was found and gives the corrected figures.

## After the owner's third walk (2026-12-02, evening)

The owner: "Way better", frame drops still there but not jarring (at full screen). Three things left: fallen logs and
one stump still losing their bark, leaves standing up in the air on inclines, and tree bases half in the air on slopes.

| What was seen | Cause | What was done |
| --- | --- | --- |
| Logs and a stump without bark (a dark core, the cut ends and rim in the air), still, at the owner's full screen. | **Found this time, and it replaces everything said about it in the two sections below.** Foliage's wind code (`tsl/wind.ts`, `instanceMatrixOf`) reads an instance's matrix from an array written into the shader as it is built, for the one mesh being built. three r187 then gives that same build to every other instanced mesh with the same material and the same kind of geometry, when the geometry has fewer than eight attributes (it binds its own instance matrix per mesh, and so takes the build to belong to no one mesh; `Instance.js`, `canReferenceInstanceData`). The island makes many meshes of each log (one for each part of the island it is scattered over), all with the tool's one bark material, and the bark's geometry has seven attributes. So every pile of logs after the first was drawn with the first pile's places: its bark went elsewhere. The cut ends and core are other materials with other geometry and stayed. Read from the shaders the card was given (`?shaders`): 34 bark meshes, three materials, and only four bark shaders, each with one mesh's count of matrices written in. Which pile came out right depended on which was built first, which is why it changed from load to load and why waiting thirty frames only seemed to cure it. | `v5/flora.ts`, `ownBuild`: the geometry of every mesh the island instances with a shared tool material is given spare attributes up to eight (never read by a shader, so never sent to the card), and three then makes each mesh's build its own. The thirty-frame wait is taken out. Checked in the load that used to break (`?woodhold=0` as it then was) and in a plain load: the stump and the log by it at (191, 106) and (188, 114) wear the tool's own bark. The fault is the tool's (it should mark such a build as one mesh's own); nothing in the tool's folder was changed. Island 3 has the same fault and is left as it is. |
| Fallen leaves standing in the air on inclines. | A patch of leaves is a flat thing one to three metres across, tilted to the slope measured 0.7 m either side of its middle. Where a bank curves, the far edge of the patch left the ground. | `lie` in `v5/flora.ts`: the patch is laid on the plane that fits the ground best under the whole of it (15 heights). Where the ground curves too much for that, a smaller patch; where even that would stand more than 8 cm off, none; and it is let down by what little is left. Measured on the 1,619 patches of leaves and twigs round the forest spot: the worst edge is 8 cm above the ground, 35 are over 5 cm, the mean is 3 cm. The same figure before the change was not taken. Logs lie on the fitted plane too. |
| Tree bases half in the air on slopes. | Each tree stood at the ground's height under its middle, so on a slope the downhill side of its foot was above the ground. | `foot` in `v5/flora.ts`: each tree is set at the lowest ground under its foot (a ring of 0.45 m or 7% of its height, whichever is more, times its size), less 5 cm; by no more than a metre, so a tree at a cliff's edge is not sunk to the cliff's foot. Stumps the same, by no more than half a metre. Of 3,790 trees, 28 still have some ground lower than their base within half a metre; those are the ones held by the limit at an edge. Two trees on slopes of about 0.6 were looked at and meet the ground. |

Not checked: full screen, and the owner's own machine; more than the two logs and two trees named; the frame drops the
owner still sees (not looked at this round); the sea floor's flat things (crusts, starfish), which now go by the same
rule as leaves and may be fewer on rough bottom.

### Later the same evening: the leaves put back, and rock beside the mount's paths

The owner, on the leaves: "I liked having the bed of leaves on the incline it looks like you just removed them." That
was so. The first fix made a patch smaller where the ground curved, left it out where it curved more, and let the rest
down into the ground; on a bank that is most patches. Now no patch is left out: where one plane will not lie on the
ground (the ground leaves it by more than 4.5 cm either way), the patch is laid as two to four smaller ones over the
same ground, each on its own plane, none smaller than 0.7 of the kind's own size. Seen on the mount's banks: the bed
is whole again and lies on the slope. Not measured again for edges in the air.

The owner: more stone cliff and rock on the slopes either side of the mount's paths. The path there ran between bare
earth banks. Five kinds are added at the end of `v5/rock.ts`'s list, within 8 to 15 m of a path on the mount: stepped
ledges (60), small crags (24), leaning slabs (10), heaps of boulders (20) and loose boulders at the path's edge (120),
all the island's dark basalt with moss and turf, and drawn out downward on a slope so they are not sunk to slivers
(the first try was). None stands on the trodden way. Seen from two places on the path: rock on both sides. Not
checked: the whole length of every path on the mount, walking into them, the frame time there, the first load's
extra building time.

### The owner's fourth look (2026-12-02, a recording at 5.27 pm)

| What was seen | Cause | What was done |
| --- | --- | --- |
| Leaves going out a few steps ahead of the walker. | Mine, from the round before. Splitting patches on banks put more copies of each kind of fallen leaf in reach than a mesh has room for (1,024; Foliage's leaf material cannot take more on WebGPU), and the rest were dropped in the order the ground's squares were gone through: whole squares on one side of the walker. On the mount all three leaf meshes stood at exactly 1,024. | `v5/flora.ts`, `lay`: the squares nearest the eye are taken first, a kind that fills up is drawn less far (so its furthest still come in a pixel at a time) and let out again when there is room, and a patch is split into two or three, not four. On the mount path afterwards: 926, 874 and 937 copies, drawn to 46 to 54 m (66 where there is room). Not walked at speed to watch for it. |
| Trees growing out of boulders. | The trees are placed first and the rock knew nothing of them; the rock added beside the mount's paths was set down on some. | `v5/rock.ts`: no rock on land is placed where a trunk would be inside it (the rock's width from its recipe, and half a metre). 16 of 3,790 trees still have rock over their foot: all at the top of the sea cliffs in the south-east, inside the cliff's own wall pieces, as they were before this round. Not changed. |
| (asked for) Leaves blowing in the wind, subtle, here and there. | | `v5/leaves.ts`, `createBlownLeaves`: 20 handfuls of five leaves. A handful waits 10 to 14 seconds, goes on two turns in five, lifts off the forest floor, tumbles 2 to 7 m down the wind close over the ground in about 3.5 seconds and settles, somewhere else each time; a harder wind carries it further and higher. Only where leaves lie. `?blown=0` leaves them out, `?blown=all` sends every handful every turn. Seen as small cards over the forest path with `?blown=all`; their motion was not watched (the preview was running in the background at a thirteenth of its speed for most of this round). |

Also found: this folder has no tsconfig, so the "type checks" run in earlier rounds checked nothing. A name used twice
in `main.ts` stopped the page at 0% until the dev server's own error was read.

### A slight depth of field (2026-12-02, asked for by the owner)

What is far off is a little soft now. `v5/look.ts`, `farBlur`: one pass over the lit picture, before the glow. Each
pixel is the mean of itself and eight round it on a disc that was nothing up to 45 m and grew to about two pixels (at
a 900-pixel-high picture; it scales with the picture) by 320 m and past it, the sky included (since made weaker: below). A neighbour counts only
by how far off it is itself, so near things stay sharp against the soft distance. three's own depth-of-field node was
not used: it is several passes and blurs what is near as well. Key F turns it on and off, `?dof=0` leaves it out,
`?dof=2` doubles it.

Seen at the beach spot, on and off: the far wooded hill is slightly soft with it, the near rocks and the sand's
ripples the same either way. Cost at the forest spot at 1024 by 768: 9.4 ms on the graphics card with it, 9.8 to 9.9
without, so nothing that can be told from the noise. **That forest figure is higher than step 7's (7.9 at most)**:
something added since (the rock on the mount is not in view there; the leaves' split patches and the leaves in the
wind are) costs a millisecond or two. Not looked into. Not checked: full screen, and how the blur reads in motion.

**The far blur flickered at full screen (the owner's recording, 7.39 pm), and was reworked.** Two frames of that
recording a thirtieth of a second apart, standing still: the far trees are not blurred but stippled, and differ in
points all over. The disc scales with the picture, so at full screen (about 2,500 pixels high as drawn) it was six
pixels across, and eight neighbours read from the full picture missed most of what lay between them: each far leaf
came out as eight sharp copies, and every move of the wind sparkled. In the preview pane the disc was two pixels and
it did not show, which is why it was not seen before it was handed over. Now the neighbours (twelve) are read from a
copy of the picture at half its size, each pixel of which is already the mean of four, and what is near is the
picture itself untouched. Checked in the pane with the blur at 2.6 times (the disc as many pixels as at full screen):
far trees are smooth, and the far band changes from frame to frame by 2.53 levels with the blur against 2.66 without
it, so it adds none. Not checked at full screen itself. Cost not measured again.

**The far blur made weaker (the owner: liked, but too strong to feel natural).** It began at 45 m and from about
145 m the picture was the soft half-size copy alone. Now it begins at 80 m and is at its most by 500 m, the disc is
0.0015 of the picture's height (was 0.0024), and the soft copy is never more than 65 parts in 100 of a pixel. At the
lake, on against off: the far hill a little softer, the trees across the water barely changed. `?dof=1.5` or `?dof=0.5`
for more or less. Not checked at full screen.

### The fish tearing (the owner's recording, 8.13 pm)

The dolphins, and the other fish, showed slits through their bodies and torn flippers. Not the swimming: the meshes
themselves. `v5/fauna.ts` (added by another session this evening) drew every animal from Beastiary's lighter mesh
(`detail: 0.5`), and that mesh comes out of the tool's simplifier in pieces. Counted in the page, edges with a
triangle on one side only: dolphin 6,315, sturgeon 6,133, arowana 2,610. With `detail: 1` (the model as made):
800, 65 and 253, and a dolphin seen from three metres is whole. All six uses in the file are at 1 now (the three
shoals, the whale shark, the crabs, the horseshoe crabs). Triangles drawn go up about two and a half times for the
shoals (dolphin 11,003 to 30,298 each). Not checked: the other fish and the crabs by eye, the frame time under water.
The simplifier's fault is the tool's and is worth reporting there.

### The lake's fish swim free (2026-12-02, asked for by the owner)

Beastiary's shoal turns every fish on one wheel about the shoal's middle, and the lake's seven kinds were all on wheels
about the same point: a roundabout. `v5/fauna.ts`, `roam`: each fish in the lake now goes its own way. It wanders,
turning a little this way and that; where the water ahead is too shallow for the depth it keeps, or it nears the
lake's edge, it turns back toward the middle; it rides up over a rise in the bed and never breaks the surface. The
tool's own update still runs, for the beat of the tail, and its wheel's places are then written over (place and
heading are two attributes of the instanced mesh; nothing of the tool is changed). The sea's shoals and the dolphins
are still on their wheels. Checked in the page: 55 fish of 7 kinds, spread from 3 to 33 m from the middle, none in
the bed, none out of the water, none past the lake's edge; and seen from under the water, scattered and heading every
way. Not checked: watched for long, or whether a fish ever swims through a rock on the lake's bed (they know the bed,
not the rock on it), or through another fish.

### The animals' sizes beside the player (2026-12-02)

Every animal is drawn at its Beastiary recipe's length in metres (measured in the page: the whale shark 8.0 m, the
crab 0.35 m), and a shoal draws each fish at 0.7 to 1.1 of that. Against a player 1.8 m tall and the real animals,
all were right but two, which `v5/fauna.ts` now draws larger (`sized`; the recipes are not changed): the dolphins,
2.4 m in the recipe and so from 1.7 m, are 2.0 to 3.2 m; the giant groupers, 1.2 m, are 1.3 to 2.0 m. Checked that
the island loads with both; their new lengths were not measured in the page (the tool keeps a shoal's scale inside
its shader).

### The sea's fish swim free, and the picture made softer (2026-12-04, asked for by the owner)

**The sea's fish.** `roam` in `v5/fauna.ts` now takes the water's level, a round to keep within and, for kinds that
keep to the bed, how far over it they swim; and every sea shoal uses it in place of the tool's travelling road or
wheel: sturgeon (45 m round, on the bed), dolphins (70 m, up to the surface), yellowfin tuna (60 m), black sturgeon
(35 m, bed), giant grouper (22 m, bed), spotted grouper (18 m, bed), leopard shark (30 m, bed). The whale shark keeps
its own circle. Checked in the page with the eye at each: every kind moves, each fish its own way, none in the bed,
none above the surface. Not watched for long; fish do not know of rock or of each other.

**Softer.** The owner: things walked up to look hard and pixelled, and the horizon still sharp for all the blur.
`v5/look.ts`: three parts in ten of the soft half-size copy of the picture are now mixed in everywhere, near things
too (`?soft=0` for none, up to `?soft=0.6`); the far blur begins at 60 m (was 80), is at its most by 380 m (was 500),
its disc is 0.0019 of the picture's height (was 0.0015) and it reaches eight parts in ten (was 6.5); and the grade
has a little less contrast and colour (the curve 0.26 for 0.34, the colour 1.2 for 1.24; `?grade=2` for island 2's).
Seen at the forest spot: softer, nothing lost that shows at that size. Not checked at full screen, where the owner
judges it, and the cost was not measured again.

## After the owner's walk (2026-12-02, an 18-minute recording at full screen)

The owner walked island 5 at full screen (the picture drawn at about 2,400 x 1,250) and reported lag and frame drops,
logs and stumps that looked broken, and reflections on the beach that showed "an orange canyon" and not the island.
The recording's corner readout was read every five seconds to find where the drops were.

| What was seen | Cause | What was done | Where |
|---|---|---|---|
| Single frames of 145 to 500 ms, most often on entering a new part of the island; fewer as the walk went on. | `compileAsync` makes every material ready for the bare canvas, but the walk draws into its own picture (four samples a pixel, a wide range of light) and into the shadow map, and the graphics card wants a pipeline for each of those again the first time a thing is drawn. | Behind the loading screen every mesh on the island is put in view at once and really drawn, once for each way the picture can be drawn. On a fresh load, a first run over the stretch that had seven such frames in the recording now has three of 50 ms and none longer; the mount and the forest had none over 34 ms. | `v5/main.ts` |
| 54 to 58 frames a second in the thick of the forest, 60 elsewhere. | At full screen the graphics card is the limit there (12.5 ms a frame with everything on, at that pixel count, in the preview pane). The island already steps its picture's fineness down on a slow machine, but only below 48 frames a second. | It now steps down an eighth at a time when a screen that has shown 60 stays under 57 for three seconds. At that pixel count, 1.6 against 2 held 60 in the forest with everything on. | `v5/main.ts` |
| Fallen logs, stumps: bark missing, a dark core, cut ends and a stump's rim hanging in the air. | First put down to Foliage's bark material not drawing them on WebGPU, and given a stand-in bark. Both were wrong: see the second walk, above. | (superseded) | |
| Reflections of red-orange cliffs on the beach and in the water. | The land was put in the mirror by taking the sky back out of the light and adding the land. The sky is several times brighter than the land, so any error in guessing what three had put there left a strong colour behind: too little taken out left sky, too much left only the land's red. | Where land fills the mirror the water's own mirror is switched off (its `specularIntensityNode`; on the wet sand, by making it matt there) and the land's light added. Nothing is subtracted. The cliffs' reflection is now a dark wall with muted gold at its edges. | `v5/mirror.ts` |

Found on the way, and fixed: the traced shadow, as joined to the tools' materials, twice cost them one more value handed
from a mesh's corners to its pixels than WebGPU's sixteen leave some of them (pipelines failed with "Total fragment input
variables count (17)"). It now takes the point's place from the pixel's own screen position and depth, which costs none.

**On capping the frame rate:** not done, and not advised. The island holds 60 nearly everywhere; the drops were single
long frames, which a cap does not remove, and a cap at 30 would halve the smoothness of the whole walk to even out one
wood.

Not checked: the walk was not repeated at full screen (the preview pane cannot be made that large; the pixel count was
matched by raising the picture's ratio); the stony beach in the owner's screenshot was not found again, so the
reflection was checked at the shore and the cliffs instead; motion.

## After the owner's second walk (2026-12-02, later)

The owner reported three things still wrong: freezes of a split second when running across the map, wet sand that
did not mirror what stood behind it, and logs and stumps that should look as they do in Foliage's studio, not wear a
stand-in. All three earlier answers (the section below) were wrong or incomplete, and are corrected here.

| What was seen | The real cause | What was done | Where |
|---|---|---|---|
| Half-second freezes at the same places on every first pass (the recording: 497, 832, 175 and 523 ms on the way onto the mount). | Not first-sight drawing, which the earlier warm-up had already dealt with. The ring of ground plants works out each 8 m cell of ground the first time it comes near, on the spot, a whole row of cells at once; a cell of the mount's flower field takes some 20 ms. | Three milliseconds of each frame go on filling cells, nearest first and 24 m beyond the ring's reach, and the ring is laid from what is filled. A cell not yet filled lies at the ring's rim, where its plants are still coming in from nothing. Fresh load, run straight onto the mount with no settling: worst frame 117 ms, against 832. A natural 40-second run from the beach: 60 frames a second, four single dropped frames, nothing longer. | `v5/flora.ts` |
| Wet sand showing a plain orange shape where a dune with trees stood behind it. | The mirror followed its ray over the height picture, which knows the land's shape and makes its colours up. It cannot show a tree, a rock or the land's real colour. | The mirror's ray is first followed through the picture itself (each step placed on the screen and compared with the picture's depth there); where it goes behind something, the picture's own colour at that spot is what the mirror shows. Wet sand shows only that, through a film drawn over the wet band; the sea and the lake use it near the eye and keep the height picture's answer only beyond 25 to 60 m, and for what is off the screen. | `v5/mirror.ts` |
| Logs and stumps not as in Foliage's studio. | Foliage's own bark material draws them correctly, but **only if it is first built after the island has finished loading**. Built during loading it comes out with the bark shell missing, and the renderer keeps that build for good. Islands 3 and 5 both built everything during loading. Why the early build is wrong was not found (it is not the shadow map, the haze, the additions, the plants' wind not yet being set, or the many-copies drawing: each was tried). | The stand-in bark is gone. Logs' and stumps' bark is kept out of everything that builds materials during loading and shown thirty frames into the walk. They are the tool's own, with its bark, shadows and the traced shade. | `v5/main.ts`, `v5/flora.ts` |

What the mirror through the picture cannot do: it only knows what is on the screen. Something behind the walker, or
hidden by something nearer, is not mirrored on wet sand at all, and in water falls back to the height picture's guess.

(The cause given in this section for the logs was wrong, and the thirty-frame wait is gone: see the third walk, above.)

Not checked: full screen (as before); the logs' moss against the studio's (the island's recipes ask for less moss
than the studio's defaults); driftwood; motion.

## Step 7: the measurements

### The timer was wrong, and what replaced it

`game.gpu()` on island 3 asks three for the graphics card's time for a frame (`resolveTimestampsAsync('render')`).
three takes a timestamp at the start and end of every render pass and **adds the passes' durations together**. On this
card the passes overlap: in one frame, six of the fifteen passes started within a tenth of a millisecond of each other
and each was timed to the same end, 3.41 ms later. Their sum counts those 3.41 ms six times.

| Check, in the forest with everything on | three's sum | First pass's start to last pass's end | Frames a second shown |
|---|---|---|---|
| Picture ratio 1.25 (as shipped) | 66 ms | 7.8 ms | 60 |
| Ratio 2 (2.6 times the pixels) | 122 ms | 12.5 ms | 52 |
| Ratio 3 (5.8 times the pixels) | 230 ms | 21.2 ms | 37 |

A frame cannot take 230 ms at 37 frames a second. The span from the first pass's start to the last pass's end tracks
the frame rate; the sum does not. `game.gpu()` on island 5 now gives the span (`game.gpu(n, true)` gives both), read
from three's own timestamp pool, which three does not hand out. It can only overstate, never understate: time the
card spent idle between two passes of one frame is inside it.

Everything below is that span: the middle of 10 frames, each setting measured three times in turn in one page load,
the preview pane at 1024 x 768, picture ratio 1.25, four samples a pixel, 60 frames a second throughout.

### Each addition, on and off (milliseconds on the graphics card)

| Spot | Nothing added | Traced shadow only | Reflections only | Shadow and reflections | Contact shade only | Everything |
|---|---|---|---|---|---|---|
| Beach | 4.8 | 4.8 | 4.8 | 4.9 | 5.6 | 5.6 |
| Forest | 6.5 | 6.6 | 6.5 | 6.6 | 7.7 | **7.9** |
| Cliffs | 5.8 | 6.0 | 5.8 | 5.9 | 6.8 | 6.9 |
| Air | 3.9 | 4.1 | 4.1 | 4.1 | 4.7 | 4.7 |
| Lake | 5.4 | 5.4 | 5.4 | 5.4 | 6.4 | 6.4 |
| Orchard | 5.2 | 5.2 | 5.2 | 5.2 | 6.3 | 6.4 |

- **The target is met**: 7.9 ms at the heaviest spot with everything on, against 16.
- The traced shadow and the reflections cost 0.2 ms or less: not told apart from nothing.
- Contact shade costs 0.8 to 1.2 ms. Step 5 put it off by default on the strength of the wrong timer (it read 6 to 14
  ms); at about a millisecond that reason is gone, so **it is on by default now**. This is a change made at the end, on
  the corrected figures, and was not looked at again at the six spots beyond what step 5 saw.

### The three islands (milliseconds on the graphics card)

| Spot | Island 2 (WebGL) | Island 3 (WebGPU) | Island 5, nothing added | Island 5, everything |
|---|---|---|---|---|
| Beach | 8.0 | 4.2 | 4.8 | 5.6 |
| Forest | 17.2 | 6.3 | 6.5 | 7.9 |
| Cliffs | 9.5 | 5.0 | 5.8 | 6.9 |
| Air | 7.7 | 3.2 | 3.9 | 4.7 |
| Lake | 10.4 | 5.0 | 5.4 | 6.4 |
| Orchard | 8.6 | 4.8 | 5.2 | 6.4 |

Islands 3 and 5 are the same measure, each in its own page load. Island 2's is its own `game.gpu()`, a WebGL timer
round one extra drawing of the frame: a different instrument, so the first column is near the others, not the same
measure. With that said, island 5 with everything on reads lower than island 2 at every spot, and all three held 60
frames a second here. Closing the gap to island 2 (the haze, the grass's sky light, the glow, the sea, the larger rock
maps) cost island 5 about half a millisecond over island 3.

### The page's own time

The page's thread, not the graphics card, is the larger part of a frame on island 5: 6.7 to 10.3 ms a frame standing
still at the six spots (beach 6.7, air 7.0, cliffs 9.1, lake 9.7, forest 10.1, orchard 10.3), by the corner readout.
The additions did not change it. That figure rises with the picture's size as well (18 ms at ratio 2, 27 ms at ratio
3), so some of it is the page waiting on the card. It was not measured walking.

### What this does to earlier conclusions

- **MISSING-V3.md's graphics-card figures** (15 to 104 ms) are the summed kind and far too large. Its page-time
  findings and its on/off findings (what was dear, what was not) are not affected in direction, only in size.
- **Step 3**: the borrowed march was put aside partly for costing "2 to 4 ms"; that was the sum, and its true cost is
  not known (likely under a millisecond). The other reason stands: it strides over a lone tree's crown.
- **Step 5**: the bounced-light path was put aside partly for costing "28 ms"; also the sum, also not re-measured. The
  other two reasons stand on their own: Foliage's near trees cannot be drawn in it, and it makes the grass wiry.

### Not measured

- A full-screen window. The forest at ratio 2 in the pane (3.1 million pixels, about a 1440p window) took 12.5 ms on
  the card with everything on and ran at 52 frames a second, the page's 18 ms being the limit. Only that one spot.
- Walking, turning, or anything in motion: all figures are standing still.
- Another machine. One graphics card, one browser.


## The six spots

| Spot | Address on islands 2 and 3 | On island 5 |
|---|---|---|
| The beach, toward the low sun over the mount | `?x=-60&z=20&yaw=2.2` | `?spot=beach` |
| The forest | `?x=200&z=100&yaw=2.2` | `?spot=forest` |
| The columnar cliffs, from the sea | `?x=110&z=-275&yaw=3.3` | `?spot=cliffs` |
| From the air, over the lake and forest | no address (see below) | `?spot=air` |
| The lake, toward the sun | `?x=100&z=-55&yaw=2.2` | `?spot=lake` |
| The orchard | `?x=150&z=-150&yaw=2.2` | `?spot=orchard` |

Two close looks were added for what the six do not show: `?spot=shore` (the shallows and foam at the beach's edge)
and `?spot=rock` (the beach boulders' skin). On island 5 `game.spot('lake')` jumps to a spot and `game.walk()` gives
the walker back.

Islands 2 and 3 only take `x`, `z` and `yaw`, and they may not be edited, so they have no address for a view from the
air or for a close look with the eye tipped down. For the captures all three islands were set from the console to the
same eye and the same line of sight (the walker placed at the spot so the shadow map and the rings of plants are laid
round it, then a free camera 1.7 m over the ground or the sea). The addresses above put the walker at the same place
facing the same way.

The captures are in `captures/` (`v2/`, `v3/`, `v5/`, and `compare-*.jpg` side by side), taken in the preview pane at
1024 x 768, picture ratio 1.25. `captures/measure.py` gives the mean colour of the same regions of each island's
captures, which is what the figures below are; `captures/compose.py` lays them side by side.

## What made island 3 look worse than island 2, and what was done

Four causes were found. Only the first two were on island 3's own list; the last three were not known.

| What was seen | Cause | What island 5 does | Where |
|---|---|---|---|
| The far trees on the mount harsh and dark, the mount without haze (the owner's screenshot). | **No plant on island 3 took the scene's haze at all.** Foliage's WebGPU materials mix the haze in only when they write their own tone curve, or when the scene has a `fogNode`. Island 3 tells them not to write their tone curve (the island has one for the whole picture) and has an ordinary `scene.fog`, so they fell between the two. The ground, rock and sea were hazed, the trees were not. At 300 m the haze is 28% of the colour. | The scene is given a `fogNode` equal to its haze, which Foliage's materials do take. | `v5/light.ts` |
| Grass darker and more orange, most of all in shade. | **three's Lambert material takes no sky light on WebGPU.** On WebGL a Lambert material is lit by the scene's environment; on WebGPU `MeshLambertNodeMaterial` instead multiplies its colour by the environment as a mirror would see it. Island 3's grass had the sun and nothing else. | The mirror is taken off and the sky's light added as WebGL has it. The light through the blades is also held back in shade again (island 3's list): the sun's shadow on a blade is noted through `receivedShadowNode`. | `v5/grass.ts` |
| No soft halo round the sun, no glow on the wet sand's glint or the sea's glitter. | **three's bloom node gives about half the glow of its WebGL bloom pass at the same settings.** Measured on the sun's halo and the sand's glint from the same spot, island 2's profile lies on island 5's at strength 0.2, not 0.1. The two blurs read the same line for line; why the node comes out weaker was not found. | Strength 0.2. | `v5/look.ts` |
| The shallows pale and milky over black sand, the foam flat white. | Terrain's WebGPU sea is one compiled function with no settings for either (island 3's list). | Worked out from what the function hands its material (colour, how much it hides, how much is foam): its mix is undone, island 2's darker, clearer shallows put in, and the foam given holes. See below for what is not exact. | `v5/sea.ts` |
| Rock maps 1,024 against 2,048. | Island 3 lowered Crag's map size to 1,024. | 2,048, as island 2's Crag had. A first visit builds the rock in about three minutes (island 3: a minute and a half). | `v5/crag-worker.ts` |

Already the same on island 3 by the time island 5 began, though its list still said otherwise: four samples a pixel
and picture ratio 1.25, and the pitted grain on rock (`rocklook.ts`).

## How close it is now

The mean colour (red, green, blue, 0 to 255) of the same region of each island's capture:

| Spot, region | Island 2 | Island 3 | Island 5 |
|---|---|---|---|
| Beach, the mount | 219 175 87 | 185 136 55 | 219 173 84 |
| Beach, the sand in front | 116 94 62 | 114 92 61 | 115 93 61 |
| Beach, the sea | 211 191 154 | 211 193 158 | 209 189 153 |
| Air, the far forest | 208 154 52 | 143 91 18 | 209 155 52 |
| Air, the plain | 188 143 36 | 188 143 36 | 189 144 36 |
| Lake, the mount | 232 194 109 | 202 156 69 | 235 195 109 |
| Lake, the grass | 196 157 49 | 174 120 13 | 195 156 49 |
| Orchard, the grass in front | 179 146 45 | 159 114 15 | 181 148 46 |
| Orchard, the grass in shade | 156 106 28 | 131 76 13 | 156 106 28 |
| Forest, the floor | 147 101 20 | 148 102 19 | 149 102 19 |
| Forest, the canopy | 116 81 14 | 115 80 14 | 115 80 14 |
| Cliffs, the rock | 30 23 14 | 30 23 15 | 30 23 15 |
| Cliffs, the open sea | 148 145 127 | 139 137 120 | 143 140 122 |

Every region is within four of island 2 except the open sea at the cliffs, which is within five and moves that much
between two captures of one island as the waves pass. Side by side the six spots read as the same picture.

## Not the same as island 2

- **The foam's pattern.** Its holes and strings come from the island's own noise picture, because the tool's sea
  function does not hand out its lace. Same recipe, different pattern.
- **The shallows at the beach's edge are a little less turquoise and the foam a little bluer** than island 2's in the
  close look (`captures/compare-shore.jpg`); the glint on the wet sand is slightly weaker.
- **The shallows' depth has no swell in it.** The island reads the depth from its own height picture; the tool's
  includes the wave's lift. The band where the bed shows is the same width but does not breathe with the swell.
- **The open sea a little darker** (about five in 255 at the cliffs). The WebGPU sea is the tool's newer one, with its
  small waves worked out on the graphics card; island 3 has the same difference.
- **The glow's strength is matched by measurement, not by cause** (above).
- **Clouds, waves, grass and falling leaves move**, so no two captures agree pixel for pixel; the comparison is by
  region and by eye.

## Step 3: sun shadow traced across the island

The shadow map reaches 82 m round the walker. Beyond it nothing shaded anything: a hill threw no shadow on the plain
behind it, and a far tree none at all. Now the sun's ray is followed from every lit point over a picture of the
island's height, and what it meets multiplies the shadow map's shadow. T switches it while walking; `?trace=0` leaves
it out altogether; `?trace=march` runs the borrowed form (below). Code: `v5/trace.ts`.

**What was borrowed** from the no-assets WebGPU island (`src/world.js` there, read only): the idea of a second height
picture holding the land and the land with its tree canopy; the ray toward the sun over it (`sunTrace`); and joining
the result to the shadow map's through each material's `receivedShadowNode`.

**What is this island's own:** the picture. The land is the island's height grid; the canopy is a crown on it wherever
Foliage's forest has a tree, from each tree's own height and reach (27 kinds, about 3,800 plants; anything under 3.5 m
is left out). No texture, model or map data came across.

**What was changed, and why.** The borrowed march asks the picture 22 times for every point on every frame. Two things
were found with it here:

- It is asked at every corner of every blade and leaf and every pixel of ground on every frame, 22 lookups each time,
  where one will do. (Its cost was first written here as 2 to 4 ms; that was three's summed timer: see step 7.)
- Its steps grow to 9 m, which strides over a lone tree's crown. The no-assets island's woods are a continuous canopy;
  this island has trees standing alone on the plain, and they threw short blobs.

The sun does not move on this island and nor does the land, so the same ray is now followed once, when the island is
made: for every cell, the height below which a point is in shadow, swept from the sunward side, once for the land
and once for the land with its crowns. A lit point asks one cell. A lone tree throws its whole shadow, and the frame
does not change. If the sun is ever moved, the sweep has to be run again (it takes well under a second).

**Do the tools' materials go through three's shadow path?** Yes, all of them: every one is built on three's own lit
node materials, and three calls `receivedShadowNode` for each. Joined on this island without asking the tools
anything: Foliage's leaf (146 materials), bark (81 across three kinds), lighter leaf (52) and solid (33) materials,
Crag's rock and the island's ground (463 standard materials together), and the grass (3). Foliage's far-tree
impostor material was not among those joined; why was not looked into, so far trees seen as impostors do not darken
in a hill's shadow.

**One thing the island had to add to make it show.** Away from the walker no grass is drawn, and the ground there is
painted as bright as the grass that would stand on it. Low sun on flat ground is a small part of that brightness, so
taking only the sun away left a shadow that could hardly be seen from the air. The traced shade therefore also dims
the ground's and the grass field's own colour, by up to 40%. That is a look, not physics.

**What it looks like.** From the air and across the plain, trees beyond the shadow map now throw long soft shadows and
slopes facing away from the sun are shaded (`captures/v5-trace/air.jpg`, `plain-toward-sun.jpg`). At the five walker's
spots it changes little, because they look toward the sun at things inside the shadow map's reach: the measured
regions are within 2 of the same view with it off, except the north cliffs' rock, which goes from 30 to 27 (it faces
away from the sun and is now in the land's shadow).

**Cost.** Not told apart from nothing: 0.2 ms or less at every spot (step 7's table). The borrowed march was first
put aside as costing 2 to 4 ms; that figure came from three's summed timer and is withdrawn (step 7).

**Limits.** Single trunks and rocks are not in the picture, so near shadows are still the shadow map's, and where the
two meet (82 m from the walker) a tree's crisp shadow gives way to a soft one. Crowns are domes of the tree's reach,
not its shape. Crag's cliffs and stacks are not in the land's layer, so they throw no traced shadow.

## Step 4: the land in the water

The sea and the wet sand already mirrored the sky, and already had the sun's glint: both are glossy materials lit by
the scene's environment, which is the sky (island 2 has the same). What neither had was the land: the mount stood over
water that showed plain sky where its reflection should lie. M switches the addition while walking; `?mirror=0` leaves
it out. Code: `v5/mirror.ts`.

**What it does.** From each point of the sea, and of the wet sand at the waterline, the mirror's ray is followed over
the same height picture the traced shadow uses. Where it strikes land or a tree's crown, the sky that three put in the
mirror is taken out and that land put in: coloured from the island's own ground pictures (zone, sand, rock; gold and
dark crowns where trees stand), lit or in traced shadow, and hazed by how far it is. The sun's glitter is taken off
where land fills the mirror and where the water lies in a hill's traced shadow.

**What was borrowed** from the no-assets island (`src/world.js`, `src/water.js` there): the ray's march (`landTrace`,
26 steps each 24% longer, out to about 540 m), colouring the strike from the map, and removing the glitter in a
hill's shadow. Added here: four halvings after the strike so the mirrored skyline is not stepped; bare rock where the
land is a wall (below).

**Can Terrain's sea take an extra term from outside? Yes**, so three's screen-space reflections were not needed. The
term is added to the material's `emissiveNode`, and the water's slope is read from what the tool's own function hands
its material (the same way `v5/sea.ts` reads its colour and foam). The tool has no setting or hook for any of this:
if its sea material is rebuilt differently the island loses the reflection and says so in the console.

**Wet sand.** The test island's sky mirror and sun glint on wet sand were not ported, because this island's ground has
them already, by its own low roughness at the waterline. Only the land's reflection was added to it.

**What it looks like** (`captures/v5-mirror/`): from the sea at the north cliffs the water now carries a dark broken
image of the wall, with sky showing between the ripples, where before it was sky to the rock's foot. At the shore the
far water under the mount is darker and gold-brown, and the sun's glitter there is narrower: that water is in the
mount's shadow. From the beach spot the change is small (a thin strip of sea under the mount).

**The lake and the streams** are the island's own water (`v5/water.ts`), and take the same term: the far bank's trees
now lie in the lake as broken orange and dark streaks under the bank (`captures/v5-mirror/lake-from-the-bank.jpg`),
and from the lake spot the water under the left-hand trees is darker. Looked at from two places on the lake only; the
streams and the waterfall's pool were not looked at. Its cost at the lake is not told apart from nothing
(step 7).

**Cost.** Not told apart from nothing at any spot (step 7's table).

**Limits and what is not the same as the real land.**

- Crag's cliffs, stacks and boulders are not in the height picture, and single trunks are not either. The mirror
  shows the land's shape and the crowns. Where the land is a wall, it is mirrored as dark rock, which stands in for
  the cliff that stands against it.
- The mirrored land's colour is made up from the ground pictures and two crown colours. It is not the picture of the
  land itself, so a red maple mirrors gold.
- The falling water at the waterfall takes none of this (it is a sheet of white water, not a mirror).
- The brightness of the mirrored land was set by eye.
- Motion was not watched: how the reflection moves with the swell is unchecked.

## Step 5: bounced light and contact shade

**Bounced light was tried and dropped. Contact shade is in, and on by default** (it was off until step 7 corrected its
cost). Code: `v5/look.ts`.

### The bounced-light path (three's SSGI steadied by TRAA), and why it failed here

The path is the no-assets island's (`src/main.js` there): the scene drawn once a pixel with its colours, normals and
motion alongside, three's `ssgi` for bounced light and shade, three's `traa` to steady it and smooth the edges. It is
still reachable by `?gi=bounced`, only to show what ruled it out:

| What was found | Detail |
|---|---|
| **Foliage's near trees cannot be drawn in it at all.** | The pass needs each point's motion, which costs two values handed from a mesh's corners to its pixels. WebGPU allows sixteen. Foliage's leaf material and its game bark material already hand on fifteen, so they come to seventeen and their pipelines fail to build ("Total vertex output variables count (17) exceeds the maximum (16)"). Every grown tree near the walker vanishes, leaving its fruit hanging in the air. The tool has no way to shed one. |
| **It does not hold the grass.** | With the shade on, the field goes dark and wiry: each blade is shaded by its neighbours a hand away. With the shade and bounce both turned to nothing, so that only TRAA's smoothing is left, the grass is acceptable but grainier than four samples a pixel. The bounce itself changed the picture very little. |
| It read as costing 28 ms a frame. | That was three's summed timer (step 7): withdrawn, and not re-measured. The two reasons above are enough. |

One of those seventeen was this island's own doing at first: the traced shadow was handed from corners to pixels for
plants and rock. It is now asked by the pixel (one lookup), which hands nothing on, so the limit is the tool's and
three's alone. This is worth knowing for porting the tools: **Foliage's WebGPU leaf and bark materials have one value
to spare, and anything that needs motion vectors (TRAA, motion blur, temporal upscaling) needs two.**

### Contact shade (three's GTAO), kept on the multisampled path

The dark where a rock meets the sand, a trunk the ground, one stone its neighbour. The scene is drawn as before, four
samples a pixel; three's `ao` works the shade out from the picture's depth at half size, three's `denoise` smooths it,
and the picture is multiplied by it (strength 0.75, radius 0.7 m). B switches it; `?shade=0` leaves it out.

- **The materials' painted normals could not be used.** Fed the normals the scene draws, the sand came out in dark
  blocks a metre across (its rippled normals on a flat mesh). The shade is worked out from the depth's own shape.
- **What it looks like:** subtle. The boulders on the beach sit a little deeper; the forest's trunks and canopy are 5
  to 8% darker, the floor and the orchard's grass 2 to 3% (`captures/v5-shade/`). The grass stays soft with it.
- **What it costs:** 0.8 to 1.2 ms a frame (step 7's table). It was first read as 6 to 14 ms by three's summed timer
  and put off by default for that; on the corrected figure it is on. `?shade=mask` draws the normals alongside only so
  that the grass field can be left out of the shade; it was not needed once the shade came from depth.

## Step 6: the second sky (not kept)

The blue sky with a warm horizon and a sun halo was written (the no-assets island's `skyColor`, with its own sun
colour, clearer haze, cloud colours and sky light, all switched together) and then removed on 2026-12-02 before it was
ever seen running: the owner prefers the gold sky and does not want the blue one on this island. Island 5 has one sky,
island 2's golden haze, from the Terrain tool.

What is left from it is harmless: the grass, the clouds and the land's reflection now read the sun's and sky's colours
as uniforms from `light.tones` rather than as fixed numbers, so the light can be changed in one place later. One thing
learned on the way that a later sky change would need: the scene's environment must be drawn again into the same
picture (`PMREMGenerator.fromScene` with `renderTarget`), since giving the scene a different picture would rebuild
every material on the island.

## Not checked

- Motion: everything above is from still captures. The sea's foam and the grass were not watched moving.
- Under water, the waterfall and the summit were not compared with island 2 on this pass.
- A walk: island 5 was only looked at from the fixed spots with a free camera.
- Whether the haze on plants matches island 2 under water (the haze node follows the scene's haze when dived, but
  this was not looked at).
- (Frame time: see step 7. The figures first written here were from three's summed timer and are withdrawn.)

## Long frames at full screen after the softer picture (4 December)

The owner saw long frames and stutter after the picture was made softer. Measured with `?timing` in a 1728 x 1080 window:

- The soft pass is not the cost. At the same resolution the forest and lake views read the same with it and without it (`?dof=0`): about 11 and 12.5 ms at a ratio of 0.85.
- The fish are not the cost: 0.2 ms of page time a frame for all of them, 0.1 to 0.3 ms on the graphics card.
- The picture's size is. At the ratio of 1.25 the island started at, a full-screen picture is 2.9 million pixels and took about 17 ms in the forest and by the lake (limit for 60 a second: 16.7). At 1.0: 13 and 15 ms. So each walk began over the limit and stuttered until the stepping rule had lowered the ratio, one blank frame a step.
- Heaviest single things at that size: the lake's water 5.5 ms by the lake; the forest's trees 3.8 ms and the ground plants 1.6 ms in the forest.

Changed (`main.ts`): the picture is held to about two million pixels from the start (`fits()`): still 1.25 in a small window, about 1.04 at 1728 x 1080, never under 0.85. `?ratio=1.25` forces the finer picture.

Not verified: none of this was seen at the owner's own full screen; the pane these were timed in was hidden, where the page runs slowly and the stepping rule lowers the ratio by itself, so the 1.25 and 1.0 figures were taken by setting the ratio by hand in one session. The session's own preview tab was left running the island between turns, which shares the graphics card with the owner's window; it is now parked on the index page at the end of a turn.

Read the same day: the two Skyrim research reports in `/Users/nikolai/Skyrim Deep Research On Game Dev/reports/`. Already here: rock grain laid by place in the world, moss and dry grass on rock that faces up, the wet band, haze from the horizon's colour, rock levels handed over by the piece's size, a far shadow from the height picture. Not here, and within this island's own files: cliffs in the far shadow, ground darkened under rock and trees, a scree skirt at cliff feet, shore bands for plants by distance from water, far trees baked per block, a cooked first load.

## Five things taken from the Skyrim research (4 December, later)

The owner asked for all five from the shortlist above. What was built, what it measured, and what it did not do.

**1. Rooted rock and trees** (`v5/root.ts`, `v5/rock.ts`). Once the rock is stood, how far each place is from the
nearest built rock is worked out on the ground's own grid (`crag.footAt`). The ground's own pictures are then painted:
bare stone against each rock's foot (to about a metre and a half), scree to three metres, the grass thinned there; and
under every tree and shrub fallen leaves with thinner, shorter grass. Not on sand, not under water. Nothing was added
to the ground's shader (it holds as many pictures as WebGPU allows): the two pictures it and the grass already read
are repainted. Crag's cobbles are scattered in the same three metres (the shingle's mask). 8,648 cells painted round
rock, 37,803 under trees. `?root=0`, `?scree=0`.

**2. Cliffs in the far shadow** (`v5/trace.ts`). The height picture the traced shadow sweeps now takes the built
rock's tops (13,067 cells raised). The mirror and the crowns still read the plain land. `?rockshade=0`.
Seen: nothing wrong from the air or from the sea. NOT seen: a clear before/after pair. The north coast's walls
throw their shadows on the sea, which takes no traced shadow, so the views tried showed no difference to the eye.

**3. Shore bands** (`v5/flora.ts`). The lake's margin plants shared one strip. They now stand by distance from the
water's edge: reeds and club-rush in the shallows, cattail at the edge, flag and marigold on the first metre and a
half of bank, a belt of sedge on the damp bank to seven metres back. The sea's shore was already banded (by height
over the sea) and was left.

**4. Far trees baked** (`v5/flora.ts`). The tool's forest stops at 190 m; past that each kind of tree is one fixed
batch of its impostors (27 batches, 3,790 trees), a copy nearer than 190 m folded away in the shader. The picture
from the air is the same with and without. It bought nothing that could be measured: the tool's own choosing took
0.16 to 0.22 ms a frame before and 0.07 to 0.14 after, and the 27 extra meshes cost the page about as much
(13.1 ms against 12.9 in the forest, within the noise). Kept because it does no harm and is the shape a larger
world needs; `?fartrees=0` puts the tool's own back.

**5. Cooked first load** (`v5/rock.ts`, `v5/cook-receiver.py`, `v5/cook.md`). The built rock is saved to files
(985 MB) and read by a browser with none kept: 14 s where it was 90 to 180. A visit with the rock already kept is
unchanged, about a minute: that time is inside Foliage's own functions and the graphics card's shader compile
(figures in `v5/cook.md`), which the island cannot cook from its side.

Frame time, same three views before and after (1024 x 768, ratio locked): graphics card 11.7 / 11.1 / 9.4 ms before,
11.4 / 10.6 / 9.5 after; page 8.1 / 12.6 / 11.2 before, 8.3 / 13.5 / 12.1 after (single half-second readings, about
half a millisecond of noise). Not checked at full screen, and not walked.

## Fish all round the island (4 December, night)

The owner: the sea's fish were in one spot, off the black-sand beach, and the sea was empty from any other shore.

Changed (`v5/fauna.ts`): each of the seven sea kinds (sturgeon, dolphin, yellowfin tuna, giant and spotted grouper,
leopard shark, black sturgeon) keeps its first home and has eight more on a ring round the coast, each at the depth
the kind keeps, the kinds' rings turned so they fall between each other; and the black sturgeon has four more in the
stretches the rings left over 60 m from any fish (`gapHomes`). 62 homes. A kind is still one shoal of Beastiary's (one
mesh, one material, one draw, nothing more to load): it only holds more fish. On each frame the fish of the homes
within 230 m of the eye are moved and written to the front of the shoal's buffers and that many are drawn
(`roamWide`); the rest are neither moved nor drawn. The whale shark, the jellyfish, the lobsters and the crabs are
where they were.

Measured: of 470 places in 1.5 to 3 m of sea water round every shore, 423 are within 30 m of a home's water, 44
within 60, 3 within 100, none further. With the eye in the water off the north, east, south and west shores: 72,
40, 62 and 65 fish drawn, all seven kinds each time, the nearest 13 to 39 m off, none in the bed or above the
surface. The animals' step costs 0.14 ms a frame.

Not seen: a clear picture of the new fish (the one view tried was inside the kelp), and nothing was swum. That kelp
view drew 19.9 million triangles at 30 frames a second in the hidden pane; not looked into.

## Small fish everywhere in the sea (4 December, late)

The owner: with fish all round the island the sea still felt empty; dolphins could be seen everywhere, little else.

Beastiary has no small sea fish, so its models are grown small (`v5/fauna.ts`, `?smallfish=0` leaves them out):
- baitfish: the yellowfin tuna at 0.28 m, a school of 42 in every 48 m square of the whole sea (232 schools, 9,744
  fish), in mid water. A school is a middle that wanders its home and the fish each at a place round it (`schoolWide`);
- bass: the peacock bass at 0.45 m, schools of 12, one to every 90 m square over water deeper than 4 m (51 schools);
- reef fish: the three oscars and the blue koi (0.3 to 0.38 m), fourteen to a home, each going its own way low over
  the bed, wherever the sea is 2 to 8 m deep (141 homes).
Each kind is one shoal of the tool's, grown at a detail of 0.15 (the baitfish is 776 triangles), and only the schools
within 85 m of the eye are moved and drawn. A fish whose place is over ground the water cannot cover is not drawn.

Measured with the eye in the water off the north, east, south and west shores: 793, 596, 648 and 719 fish drawn
(40 to 72 before); 81, 48, 14 and 74 of them within 30 m; 127 to 279 within 60 m; none in the bed or above the
surface. About a million more triangles when among them; the animals' step 0.2 ms a frame; graphics time in those
views 5.4 to 8.4 ms at 1024 x 768. Seen in one close picture: a school round the eye, another further off.

Not done: the south view has few fish close in (14 within 30 m). The baitfish show their facets from under a metre.
They are freshwater and tuna models standing in for sea fish; real small sea fish would have to be made in Beastiary.
Not swum, and not seen at full screen.

## The birds (4 December)

The owner: "Go into the animal studio and can you add the birds from there to the island." Beastiary has seven, all
on its `wings` rig, and all seven are on the island now (`v5/birds.ts`, made after the other animals; `?without=birds`
leaves them out). 38 birds, each one of the tool's skinned beasts playing the tool's own clips:

- **Seagulls**, three on each of four beaches round the coast (the first is the black beach). They stand, walk, hop
  and peck, take off when the walker comes within 7 m or when they have stood long enough, wheel over the beach
  flapping and gliding, and land again where the walker is not.
- **Ravens**, a pair at each of three places inland, on the dirt paths of the plains and the hill. Same behaviour,
  higher. They were first put on open grass and could not be seen at all: the grass is a metre tall.
- **Brown seabirds**, a pair off each of four sides of the island, 70 m out, always flying, low over the water.
- **Penguins** (king, African, crested, little blue), three of each in one colony on the sand at about x −110, z 10,
  just along from the black beach. They stand, waddle, flap, shake their heads, and run from a walker within 4.5 m.

What was checked, in the small preview pane: the full island loads with nothing missing; the penguins, a standing
gull, a gull in flight, a gull throwing its wings up to take off, and a raven on a path were each seen in a picture;
the whole round (stand, take off, fly, glide, come in, land, stand) was followed by stepping the birds' clock and
reading their states. Making the 38 takes 1.5 s of the load. With 25 of them in view from the start the graphics
card's time did not change measurably (7.4 to 9.6 ms either way) and the page's time read about 0.6 ms higher.

Not checked or not right:

- Nothing was watched moving at full speed (the hidden pane draws a few frames a second), so how the take-off and the
  landing look in motion, and whether feet slide when walking, is unseen. A landing was never caught in a picture.
- The change from flapping to gliding and back is a cut made where the two poses nearly agree, not a blend: the tool
  starts every clip at its beginning and has no way to mix two.
- The folded wing is the tool's (swept back and drawn in smaller): on a standing gull it reads a little droopy.
- A bird flies through a tree if one is in its way when landing or taking off; in level flight it keeps 13 to 20 m
  over land.
- Penguins on a warm gold island are there because they are in the studio; they do not swim.
- The ravens' pictures were taken with the plants off; on the full island they were not looked at again after being
  moved to the paths.

## Sedge on the black sand stippled and vanishing (4 December)

The owner's recording: tufts on the beach drawn as a scatter of dots, coming and going as the camera moved. Cause: the
lake-margin sedge added with the five Skyrim items is the same plant grown the same way as the beach's sedge, so
`partsOf` handed both ring kinds the same geometry, and the second kind's list of fades replaced the first's on it.
The beach sedge was then drawn by the lake sedge's fades. Mended in `v5/flora.ts` (`own`): a ring kind whose geometry
already carries a fade gets a twin geometry on the same buffers with its own fade. Checked: the four sedge meshes now
have four geometries, the beach's 119 copies read 93 full and 26 coming in at the rim, and a picture of the beach
shows the tufts solid. Not checked by walking it. No other pair of ring kinds shared a geometry.

## Penguins made larger (4 December)

The owner: "the penguins all feel too small". The tool's recipes are true to life (king 0.9 m, African 0.65, crested
0.5, little blue 0.33). On the island they are now drawn at 1.4, 1.55, 1.7 and 2 times that (`v5/birds.ts`, `grown`):
measured in the preview at about 1.2 to 1.27 m, 1.05 to 1.08, 0.78 to 0.86 and 0.65 to 0.7 m. The recipes are not
changed. Whether that is large enough is the owner's call.

## Penguins spread round the coast (4 December)

The owner asked for more penguins, spread out and not only by where the walk begins, and only on beaches, sand bars
and rocks. There are now 48 in eight colonies of six (there were 12 in one), in `v5/birds.ts`: the first colony is
still the one along from the black beach, each next one is the place furthest from those already chosen, taken from
the beach sand and the rock/sand bars, never within 45 m of a gull beach. Each colony is four of one kind and two of
the next, the kinds taking turns round the coast. A penguin keeps to ground that is under 3.5 m above the sea,
nearly level and within 16 m of the waterline, and within 15 m of its colony.

Checked in the quick preview (`?only=animals,birds`): 48 penguins, six in every colony, none left stacked on a
colony's centre, nothing missing; pictures of two colonies (a bar off the north-east, the east beach) show them on
sand by the water. Not checked: the other six colonies in a picture, the full island with its shore rocks standing
(there a penguin's ground includes the rock tops), and the cost of 36 more birds, of which only those within 170 m
are drawn and moved.

## The island is the front page; the loading screen says how far and how long (5 December)

**Only this island.** The owner asked to be rid of the other versions and have only this one. The front page
(`index.html`) is now this island's page; the chooser of five islands is gone, and so is the "← Islands" link.
`v5.html` sends an old link on to `/`, keeping whatever follows the `?`. `vite.config.ts` builds only those two pages.
The earlier islands' files were then deleted on the owner's word ("Delete them", 5 December): `v1.html` to
`v4.html`, `src/`, `v2/`, `v3/`, `v4/` and `tools-webgl/` (the WebGL snapshots of the tools that only islands 1 and 2
read). The folder is not under git, so they cannot be brought back from here. Kept: the earlier islands' notes
(`MISSING.md`, `MISSING-V2.md` to `-V4.md`), the comparison pictures in `captures/`, and `vite.config.ts` as it was,
which still names the older generation of tools and now resolves it to nothing. After the delete the whole island
loaded in the preview with nothing missing.

**The loading screen** (`v5/loading.ts`, the page's markup and style, four more `step` calls in `v5/main.ts`):
 - under the bar, the ten stages in order (land, sea and sky, grass, plants, animals, birds, rock, light, materials,
   first look), each marked done, doing or to come; the line above still names the very thing being made;
 - a clock: time so far, and about how long is left;
 - the bar and the percentage now show time, not the callers' made-up shares (the plants had 83% of the bar and the
   rock 1%). The last load in this browser is remembered (when each share was reached, and the whole time) and this
   load is shown against it. A first load in a browser has nothing to go by: it shows the old shares and says there
   is no estimate yet. A load that ran while the page was hidden is not remembered.

Seen in the preview: the front page opening the island with nothing missing, `/v5.html?fixed` arriving at `/?fixed`,
the stages ticking over on a first load, and the time left counting down on a second load against a history written
by hand (a real saved history could not be made there, the pane being starved of frames). Not seen: how good the
estimate is on the owner's machine at full screen; it will be as good as one load is like the last.

## The `vec4()` error in the console (5 December)

Every load printed `THREE.TSL: Length of 'vec4()' data exceeds maximum length of output type`, twice. It came from
the film of reflected land on the wet sand (`v5/mirror.ts`): its opacity was given the mirror's `share`, which is
three numbers, so `vec4()` was handed six. three took the first and complained. The three are alike (the mirror's
colour is grey), so the film now takes `share.x` and the picture is the same as before. Found with a new
`?nodetrace`, which makes three's shader errors say where the node was made. After the fix a load ran to "Ready"
(land, sea, traced shadow and mirror, no plants or rock) with no new error in the console; the whole island was not
reloaded for this.

## Made ready for GitHub and a live demo (5 December)

The owner asked for the island on GitHub with a Pages site that opens the live demo, and pushes it himself from
GitHub Desktop. Done here: `npm run build` now writes a site that stands alone to `docs/` (121 MB): addresses are
relative (`import.meta.env.BASE_URL` in `ground.ts`, `flora.ts`, `rock.ts`), the tools' ground, bark and leaf
pictures are copied in, the rock worker is bundled with the tools resolved. A git repository was started and the
first commit made; nothing was pushed. `public/cooked-v5/` (1 GB of cooked rock) is ignored and not in the site, so
a visitor's browser builds the rock on a first visit.

Seen: the built site served from a sub-folder address (as Pages serves it) loading the island without rock to
"Ready", nothing missing and no failed request; and with rock only, the rock worker building (12 kinds after half a
minute). Not seen: a whole first visit with rock to the end in the built site, or the site on GitHub itself. The
Pages setting (Settings, Pages, branch main, folder /docs) is the owner's to switch on: README.md.
