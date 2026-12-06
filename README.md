# Island test with my assets

## Live demo (GitHub Pages)

The built island is in `docs/` and is what GitHub Pages serves. To switch it on, once, after the first push: the
repository's **Settings → Pages → Build and deployment → Source: "Deploy from a branch"**, branch **main**, folder
**/docs**. The demo is then at `https://<your GitHub name>.github.io/<repository name>/`. It needs a browser with
WebGPU (Chrome, Edge, or Safari 26).

To update the demo after changing the island:

```bash
npm run build
```

then commit and push (`docs/` is rebuilt whole each time). GitHub cannot build it itself: the island reads the tools
from their own folders on this machine, and the build bundles what it uses of them into `docs/`.

A first visit opens on a start screen that asks for a quality (Low, Medium, High, with one suggested from the
computer's cores and memory). The choice is kept in the browser. On the island, `O` or the Settings button opens every
setting; most act at once, and the ones that decide what a load builds (ground plants, tree detail, animals, birds,
near shadows, rock detail) are marked and take a reload. `?quality=low` in a link fixes the preset. See `v5/settings.ts`.

On a phone or tablet the start screen also offers a Phone preset, below Low (the smallest picture, rock with
small maps and without its fullest mesh, half the kinds of tree and none drawn as the full grown model, one model a
ground plant, no fish or birds), and the island is worked by touch: the left thumb walks
(a stick appears under it; pushed to its edge it runs), a finger dragged elsewhere looks, and there are Jump, Dive
and View buttons. It can be held upright or on its side. See `v5/touch.ts`. `?touch` shows the touch controls on a
computer, for testing. The preset is cut for memory: a phone's browser takes a page away when it holds too much
(Safari on an iPhone 11 Pro reloaded the first version half way through its load, which held 1.4 GB of data and gave
the graphics card another 1.5 GB; it now holds about 0.5 GB and 0.3 GB, measured in a desktop browser's phone
emulation). The tools' pictures are made at full size and then reduced (`v5/lean.ts`). Not yet confirmed on a phone.

The demo carries the rock already built (`docs/cooked-v5/`: about 460 MB at 1,024-pixel maps and 80 MB at 256 for
phones, copied from `public/cooked-v5/rock/` and `rock-256/` by the build), so a visitor's browser downloads it and builds none. To cook it again after a change to the rock, see
[v5/cook.md](v5/cook.md).

A small walkable island in three.js, built from the hand-drawn map and reference photos, using four sibling tools
read straight from their own folders (none of them is edited):

- **World Builder | Terrian builder** — the sea, surf, sky, daylight and ground packs.
- **Foliage Generator** — every tree, grass, fern, leaf litter, log and loose stone, plus far-tree impostors.
- **Stone-Cliff Generator** — the columnar basalt cliff walls and knobs.
- **Web Texture Studio Texture.io** — the walker's cloak and boots.
- **Beastiary** — the animals, on island 5 only: red arowana in the lake, sturgeon off the black-sand beach, a pod of dolphins and a whale shark further out, blue swimmer
  crabs on the wet sand, horseshoe crabs and lobsters on the bed in the shallows, six more kinds of fish in the lake, and in
  the sea tuna, groupers, leopard sharks, black sturgeon and pink jellyfish (`v5/fauna.ts`; `?without=animals` leaves them out). The tuna, the sturgeon and the dolphins travel as schools along the shore.

There are five islands, and the opening page lets you choose between them:

- **v1, the gold island** (`src/`, `v1.html`): the first build. What the tools lacked then is in [MISSING.md](MISSING.md).
- **v2, the Japanese island** (`v2/`, `v2.html`): the same land and colours rebuilt as a volcanic island off Japan in
  late autumn, with the tools' newer trees, forest drawing, sea rocks and underwater plants. The brief is
  [JAPAN-RESEARCH.md](JAPAN-RESEARCH.md); what changed and what is still missing is in [MISSING-V2.md](MISSING-V2.md).
- **v3, the WebGPU island** (`v3/`, `v3.html`): the Japanese island again, drawn with three's WebGPU renderer and
  the tools' WebGPU versions. It needs a browser with WebGPU. What changed for it is in [MISSING-V3.md](MISSING-V3.md).
- **v4, the tools' own island** (`v4/`, `v4.html`): a new island, not a port, made the WebGPU tools' own way:
  Terrain's land, rivers and sea, Foliage's forest and grass, Crag's rock in Terrain's slots. See [MISSING-V4.md](MISSING-V4.md).

- **v5, the WebGPU gold island** (`v5/`, `v5.html`): island 3 carried on until it matches island 2's picture (haze on
  the plants, sky light on the grass, the glow, the sea's shallows and foam, the rock's maps), with three things added
  on top: sun shadow traced across the whole island, the land mirrored in the sea, lake and wet sand, and contact
  shade. Keys T, M and B switch them; `?trace=0`, `?mirror=0`, `?shade=0` leave them out.
  `?spot=beach|forest|cliffs|air|lake|orchard` opens on one of six fixed views. What was found, the measurements and
  what is still different are in [MISSING-V5.md](MISSING-V5.md); the side-by-side captures are in `captures/`.

v1 and v2 are kept as they were so they can all be compared. Each island has a link back to the chooser in its top right corner.

## Run

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5230: it opens island 5, the one being worked on (since 5 December the front page is that island and the chooser is gone; `/v5.html` sends you to it). The earlier islands (1 to 4) and the WebGL tool snapshots they read (`tools-webgl/`) were deleted on 5 December; what this file says about them below is history. Islands 1 and 2 read the tools' last WebGL versions from `tools-webgl/` (snapshots kept in this project); islands 3, 4 and 5 read the tools' own folders, and Foliage's WebGPU port from "Foliage WebGPU". The tool folders are expected in your home folder under their usual names;
`TERRAIN_DIR`, `FOLIAGE_DIR`, `CRAG_DIR` and `TEXTURES_DIR` override them.

## Controls

WASD move · Shift run · Space jump · C dive / surface (in deep water) · mouse look (click to capture) · V first / third person · wheel moves the
third-person camera in and out. Deep water is swum. On island 5: T traced sun shadow, M the land in the water, B contact shade.

Address options: `?x=&z=&yaw=` where to start, `?third` to start in third person, `?quality=low|medium|high`,
`?fixed` to stop the picture and grass stepping down on a slow machine. On islands 3 to 5, `?timing` turns on the graphics card's timer
for `game.gpu()`; only island 5's gives a figure to trust (MISSING-V5.md, step 7).

## For building a game on it

`window.game` holds the scene, camera, renderer, terrain, map, player and `onUpdate` (a list of functions called
every frame with the seconds since the last). `game.world.groundAt(x, z)` is the ground's height, `game.zoneAt(x, z)`
the zone's name, and `game.block(x, z, radius)` adds an obstacle.
