import { defineConfig, type Plugin } from 'vite';
import { resolve, join, normalize } from 'node:path';
import { homedir } from 'node:os';
import { createReadStream, existsSync, statSync, cpSync, writeFileSync, mkdirSync } from 'node:fs';

// The islands read the owner's tools from their own folders, read only (nothing in them is edited):
// Terrain (land, sea, sky), Foliage (plants), Crag (rock), Natural Textures (materials), Beastiary (animals: island 5).
const home = homedir();
// Two generations of each tool. Islands 1 and 2 (src/, v2/) are WebGL and read the tools as they were when those
// islands were built; islands 3, 4 and 5 (v3/, v4/, v5/) are WebGPU and read the tools as they are now.
//  - Terrain, Crag and Natural Textures have since dropped their WebGL code, so their last WebGL versions are kept
//    here as snapshots (tools-webgl/, taken with `git archive`, which only reads the tools' folders).
//  - Foliage's WebGL version is still its own folder; its WebGPU port is a second folder.
const SNAP = resolve(__dirname, 'tools-webgl');
const OLD: Record<string, string> = {
  terrain: process.env.TERRAIN_DIR ?? resolve(SNAP, 'terrain'),
  foliage: process.env.FOLIAGE_DIR ?? resolve(home, 'Foliage Generator'),
  crag: process.env.CRAG_DIR ?? resolve(SNAP, 'crag'),
  'natural-textures': process.env.TEXTURES_DIR ?? resolve(SNAP, 'textures'),
};
const NEW: Record<string, string> = {
  terrain: process.env.TERRAIN_GPU_DIR ?? resolve(home, 'World Builder | Terrian builder'),
  foliage: process.env.FOLIAGE_GPU_DIR ?? resolve(home, 'Foliage WebGPU'),
  crag: process.env.CRAG_GPU_DIR ?? resolve(home, 'Stone-Cliff Generator'),
  'natural-textures': process.env.TEXTURES_GPU_DIR ?? resolve(home, 'Web Texture Studio Texture.io'),
  // (Beastiary is WebGPU only and has no older generation: only island 5 reads it)
  beastiary: process.env.BEASTIARY_DIR ?? resolve(home, 'Beastiary'),
};
/** Folders at a tool's root that are read as they are (recipes, presets), not as code packages. */
const ROOTS = new Set(['plants', 'grounds', 'rocks', 'materials', 'biomes', 'reef', 'scenes', 'beasts']);
const under = (file: string, dir: string) => file === dir || file.startsWith(dir + '/');
/** Which generation a file belongs to: island 3 and the WebGPU tools' own files are new; everything else is old. */
const generationOf = (importer: string | undefined) => { const f = (importer ?? '').split('?')[0]; return under(f, resolve(__dirname, 'v3')) || under(f, resolve(__dirname, 'v4')) || under(f, resolve(__dirname, 'v5')) || Object.values(NEW).some((d) => under(f, d)) ? NEW : OLD; };
/** '@foliage/three/world' -> <foliage>/packages/three/src/world.ts; '@crag/rocks/a/b/recipe.json' -> <crag>/rocks/a/b/recipe.json. */
const toolPath = (source: string, tools: Record<string, string>): string | null => {
  const m = /^@(terrain|foliage|crag|natural-textures|beastiary)\/([^/]+)(?:\/(.*))?$/.exec(source);
  if (!m) return null;
  const [, tool, pkg, rest] = m, root = tools[tool] ?? NEW[tool];
  if (ROOTS.has(pkg)) return resolve(root, pkg, rest ?? '');
  const src = resolve(root, 'packages', pkg, 'src');
  if (!rest) return resolve(src, 'index.ts');
  for (const c of [resolve(src, rest + '.ts'), resolve(src, rest, 'index.ts'), resolve(src, rest)]) if (existsSync(c)) return c;
  return resolve(src, rest);
};
const tools = (): Plugin => ({
  name: 'tools-by-generation', enforce: 'pre',
  async resolveId(source, importer, options) {
    const file = toolPath(source, generationOf(importer));
    if (!file) return null;
    // (a pattern for import.meta.glob is handed back as it stands; a file goes through the usual resolver)
    if (file.includes('*')) return file;
    return (await this.resolve(file, importer, { ...options, skipSelf: true })) ?? file;
  },
});

const TYPES: Record<string, string> = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };
/** Serves each tool's assets folder under its own address: /terrain-assets/…, /foliage-assets/… */
const toolAssets = (mounts: Record<string, string>): Plugin => ({
  name: 'tool-assets',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = decodeURIComponent((req.url ?? '').split('?')[0]);
      for (const [mount, dir] of Object.entries(mounts)) {
        if (!url.startsWith(mount + '/')) continue;
        const file = normalize(join(dir, url.slice(mount.length)));
        if (!file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) { res.statusCode = 404; res.end(); return; }
        const ext = file.slice(file.lastIndexOf('.'));
        res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'max-age=3600');
        createReadStream(file).pipe(res);
        return;
      }
      next();
    });
  },
});

// The public site (GitHub Pages). `npm run build` writes the whole island to docs/, which is committed and served as
// it stands: GitHub cannot build it, since the tools are other folders on the owner's machine. Addresses in the
// built pages are relative, so the site works under any repository name. The tools' pictures the island reads
// (ground packs, bark and leaf packs), which the dev server hands out from the tools' own folders, are copied in.
// The cooked rock (public/cooked-v5/rock, at 1,024-pixel maps) is copied in too, so a visitor's browser builds none.
// (At 2,048 it was about 1 GB, which a site on Pages may hold in all; it was left out and a first visit took five minutes.)
const site = (): Plugin => ({
  name: 'site-assets', apply: 'build',
  closeBundle() {
    const out = resolve(__dirname, 'docs');
    cpSync(resolve(NEW.terrain, 'assets', 'ground'), resolve(out, 'terrain3-assets', 'ground'), { recursive: true });
    for (const kind of ['bark', 'leaf']) cpSync(resolve(NEW.foliage, 'assets', kind), resolve(out, 'foliage3-assets', kind), { recursive: true });
    // (no Jekyll: the files are served as they are)
    writeFileSync(resolve(out, '.nojekyll'), '');
    // (the cooked rock, so a visitor's browser reads it and builds none; with none cooked, an empty list, so the
    // page's question gets an answer and not a 404 in the console)
    // (rock: the rock at 1,024-pixel maps; rock-256: the phone's)
    for (const folder of ['rock', 'rock-256']) {
      const rock = resolve(__dirname, 'public', 'cooked-v5', folder);
      mkdirSync(resolve(out, 'cooked-v5', folder), { recursive: true });
      if (existsSync(resolve(rock, 'index.json'))) cpSync(rock, resolve(out, 'cooked-v5', folder), { recursive: true, filter: (f) => !f.endsWith('.part') });
      else writeFileSync(resolve(out, 'cooked-v5', folder, 'index.json'), '[]');
    }
  },
});

export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  publicDir: command === 'build' ? false : 'public',
  plugins: [tools(), site(), toolAssets({ '/terrain-assets': resolve(OLD.terrain, 'assets'), '/foliage-assets': resolve(OLD.foliage, 'assets'), '/terrain3-assets': resolve(NEW.terrain, 'assets'), '/foliage3-assets': resolve(NEW.foliage, 'assets'), '/crag3-assets': resolve(NEW.crag, 'assets'), '/textures3-assets': resolve(NEW['natural-textures'], 'assets') })],
  resolve: {
    dedupe: ['three'],
  },
  // (a worker is bundled apart from the page and needs the tools' names resolved for it too)
  worker: { format: 'es', plugins: () => [tools()] },
  server: { port: 5230, strictPort: true, fs: { allow: [__dirname, ...Object.values(OLD), ...Object.values(NEW)] } },
  build: { target: 'es2022', outDir: 'docs', emptyOutDir: true, rollupOptions: { input: { index: resolve(__dirname, 'index.html'), v5: resolve(__dirname, 'v5.html') } } },
}));
