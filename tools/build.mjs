import { build } from 'esbuild';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

const check = process.argv.includes('--check');
const outdir = 'assets';

async function bundle(entry, define = {}) {
  const { outputFiles } = await build({
    entryPoints: ['js/' + entry],
    outdir,
    entryNames: '[name]-[hash]',
    bundle: true,
    format: 'esm',
    target: 'es2019',
    supported: { 'import-meta': true },
    charset: 'utf8',
    minify: true,
    legalComments: 'inline',
    alias: {
      three: resolve('vendor/three.module.min.js'),
      'three/addons/controls/OrbitControls.js': resolve('vendor/OrbitControls.js'),
    },
    define,
    write: false,
  });
  return outputFiles[0];
}

// Include the worker's content hash in the entry bundle too. A single HTML
// response pins both scripts, even when Pages or the browser caches old files.
const worker = await bundle('tile-worker.js');
const main = await bundle('main.js', { __TILE_WORKER__: JSON.stringify('./' + basename(worker.path)) });
const html = await readFile('index.html', 'utf8');
const src = /\.\/assets\/main-[\w-]+\.js/g;
if (html.match(src)?.length !== 1) throw new Error('Expected one map entry in index.html');
const updated = html.replace(src, './assets/' + basename(main.path));
const outputs = [worker, main];
if (check) {
  for (const file of outputs) {
    const current = await readFile(file.path).catch(() => null);
    if (!current?.equals(file.contents)) throw new Error('Outdated map bundle. Run npm run build.');
  }
  if (updated !== html) throw new Error('Outdated map entry. Run npm run build.');
} else {
  await mkdir(outdir, { recursive: true });
  for (const file of outputs) {
    await writeFile(file.path, file.contents);
    console.log(basename(file.path), file.contents.length, 'bytes');
  }
  if (updated !== html) await writeFile('index.html', updated);
  for (const file of await readdir(outdir)) {
    if (/^(main|tile-worker)-[A-Z0-9]{8}\.js$/.test(file) && !outputs.some(o => basename(o.path) === file))
      await unlink(resolve(outdir, file));
  }
}
