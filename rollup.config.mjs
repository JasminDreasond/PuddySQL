import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import preserveDirectories from 'rollup-preserve-directives';
const pkg = JSON.parse(fs.readFileSync('./package.json'));

import fs from 'fs';
import path from 'path';

// Function to get all .js files from src/
function getAllInputFiles(dir = 'src') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return getAllInputFiles(fullPath);
    if (entry.isFile() && entry.name.endsWith('.mjs')) return fullPath;
    return [];
  });
  return files;
}

const inputFiles = getAllInputFiles();

// Prepare Plugins
const plugins = [resolve({ preferBuiltins: true }), json(), commonjs(), preserveDirectories()];

export default [
  {
    input: [
      ...new Set(
        Object.values(pkg.exports).map(({ import: file }) => file.replace('./dist/', './src/')),
      ),
    ],
    external: ['@sqlite.org/sqlite-wasm'],
    output: {
      dir: 'dist/browser',
      format: 'es',
      entryFileNames: '[name].mjs',
      chunkFileNames: '[name].mjs',
    },
    plugins: [
      {
        name: 'browser-drivers',
        resolveId(id) {
          if (id === './Drivers.mjs') return path.resolve('src/BrowserDrivers.mjs');
        },
      },
      resolve({ browser: true, preferBuiltins: false }),
      commonjs(),
    ],
  },
  // CJS
  {
    external: [...Object.keys(pkg.dependencies || {}), '@sqlite.org/sqlite-wasm'],
    input: inputFiles,
    output: {
      dir: 'dist',
      format: 'cjs',
      sourcemap: false,
      preserveModules: true,
      preserveModulesRoot: 'src',
      entryFileNames: '[name].cjs',
    },
    plugins,
  },
];
