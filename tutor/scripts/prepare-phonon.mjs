import { cp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const manifest = require.resolve('phonon-tts/package.json');
const { version } = require(manifest);

// Preserve the official worker's relative module and WASM URLs. Bundling it with
// Turbopack can hang the production build; the package is already a browser build.
await cp(dirname(manifest), fileURLToPath(new URL('../public/phonon/' + version, import.meta.url)), {
  recursive: true,
});
