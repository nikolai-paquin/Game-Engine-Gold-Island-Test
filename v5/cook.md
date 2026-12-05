# Cooking island 5's rock to files

Island 5 builds its rock with Crag in the browser and keeps what it built in that browser's own store. A browser with
nothing kept (a first visit, another browser, cleared site data) builds all of it again: a minute and a half to
three. The built rock can instead be read from files under `public/cooked-v5/rock/`.

## What is there

- `public/cooked-v5/rock/<name>.rock`: one built rock, gzipped (about 10 MB each; 119 files, 985 MB, cooked 2026-12-04).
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
