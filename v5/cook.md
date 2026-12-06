# Cooking island 5's rock to files

Island 5 builds its rock with Crag in the browser and keeps what it built in that browser's own store. A browser with
nothing kept (a first visit, another browser, cleared site data) builds all of it again: a minute and a half to
three. The built rock can instead be read from files under `public/cooked-v5/rock/`.

## What is there

- `public/cooked-v5/rock/<name>.rock`: one built rock, gzipped (119 files, 404 MB, cooked 2026-12-05 with the rock's
  maps at 1,024 pixels). `npm run build` copies this folder into `docs/`, so the site on GitHub Pages carries it
  and a visitor's browser builds no rock: a first visit to the built site took 1:19 here, against 4:43 building it.
- `public/cooked-v5/rock-256/`: the phone preset's rock, maps at 256 pixels (119 files, 77 MB, cooked 2026-12-06),
  also copied into `docs/`. To cook it again: `python3 v5/cook-receiver.py rock-256`, then open
  `http://localhost:5230/?quality=phone&cook`.
- `public/cooked-v5/rock-2048/`: the earlier cook at 2,048-pixel maps (985 MB), read with `?rockmap=2048`. Not in the
  site: with it the site would pass the 1 GB a Pages site may hold. It can be deleted.
- `public/cooked-v5/rock/index.json`: the names that exist.
- A name is a hash of the rock's key: the store's version (`VERSION` in `v5/rock.ts`), its whole recipe, its piece and
  its detail. Change any of those and that rock has no file: it is built as before, and the files should be cooked again.

## Cooking again

Open the island once in the usual way first, so its rock is built and kept. Then:

```bash
python3 v5/cook-receiver.py
```

and open `http://localhost:5230/v5.html?cook`. The loading screen counts the rock as it is saved; when the walk
begins the files are written. Stop the receiver with Ctrl-C. It listens on this machine only (127.0.0.1:5231) and
writes only into `public/cooked-v5/rock/`. Old files whose names are no longer in `index.json` can be deleted.

## Checking

- `?rockstore=0`: the browser's store is neither read nor written, so the rock must come from the files (or be built).
- `?rockfiles=0`: the files are not read.
- `game.rockFrom` in the console: how many rock loads came from the store, from files, or were built.

Measured 2026-12-04 with `?rockstore=0`: 142 loads from files, none built, 14 s for the rock (6 s from the store).

## What is not cooked, and why

On a visit with the rock already kept, the load is about a minute. Measured: 14 s making the plants' materials
(`createPlant`), 10 s thinning the trees' leaves for their far forms (`bakeGamePlant`), 2 s baking impostors, 7 s
bark, 6 s the forest floor, 20 s getting every material ready on the graphics card. All but the last are inside the
Foliage tool's own functions, which hand back live objects and take nothing saved back in; cooking them needs a
change in the tool. Growing the plants themselves takes 0.2 s.
