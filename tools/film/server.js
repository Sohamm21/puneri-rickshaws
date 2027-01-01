import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
// Files of the game that a camera from close by needs better, by their name.
const REPAIRS = {
  'createMap.js': './repairs/createMap.js',
  'destinationMarker.js': './repairs/noMarkers.js',
  'fallenPerson.js': './repairs/fallenPerson.js',
  'fareMarkers.js': './repairs/noMarkers.js',
  'potholeDebris.js': './repairs/potholeDebris.js',
  'treeModel.js': './repairs/treeModel.js'
};

// Gives the game the repaired files while it is filmed. The repairs themselves still get the files of the game.
const repairModels = {
  name: 'film-repairs',
  enforce: 'pre',
  resolveId(source, importer = '') {
    const repair = REPAIRS[source.split('/').at(-1)];
    if (!repair || importer.includes('/film/repairs/')) return null;
    return fileURLToPath(new URL(repair, import.meta.url)).replaceAll('\\', '/');
  }
};

// Starts the page of the film camera on a port of its own. It does not reload when somebody saves a file.
// `cacheDir` is a folder outside the repository. Returns its address and how to stop it.
export async function startServer({ port, cacheDir }) {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    cacheDir,
    logLevel: 'error',
    plugins: [repairModels],
    optimizeDeps: {
      entries: ['tools/film/page/index.html', 'client/main.js'],
      include: ['three', '@dimforge/rapier3d-compat']
    },
    server: { port, strictPort: true, hmr: false, watch: null, open: false }
  });
  await server.listen();
  return {
    address: `http://localhost:${port}/tools/film/page/index.html`,
    stop: () => server.close()
  };
}
