import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

// Even a malformed release command should invalidate an older upload.
if (process.argv.includes('--package')) rmSync('PluginZip.zip', { force: true });

const { values } = parseArgs({
  options: {
    sdk: { type: 'string' },
    package: { type: 'boolean' },
    'min-version': { type: 'string' },
  },
});

const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
if (values.package) {
  const version = values['min-version'];
  if (!version || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error('Pass --min-version X.Y.Z for the first compatible RemNote release.');
  }
  const [major, minor, patch] = version.split('.').map(Number);
  // The 1.30.22 beta shipped before both queue APIs landed.
  if (
    ![major, minor, patch].every(Number.isSafeInteger) ||
    major < 1 || (major === 1 && (minor < 30 || (minor === 30 && patch <= 22)))
  ) {
    throw new Error('Expected a compatible RemNote version newer than 1.30.22.');
  }
  manifest.minimumRemNoteVersion = { major, minor, patch };
} else if (values['min-version']) {
  throw new Error('Use npm run package to set a minimum RemNote version.');
}

if (!values.sdk) {
  throw new Error('Pass --sdk with the path to the compatible plugin SDK src directory.');
}

// Until the queue API is on npm, bundle the SDK source with the same React
// instance as the widget, even if the SDK checkout has its own node_modules.
const { outputFiles } = await build({
  entryPoints: ['src/plugin.tsx'],
  outfile: 'index.js',
  write: false,
  bundle: true,
  minify: true,
  target: 'es2020',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: {
    '@remnote/plugin-sdk': resolve(values.sdk, 'index.ts'),
    ...Object.fromEntries(
      Object.keys(dependencies).map(name => [name, resolve('node_modules', name)]),
    ),
    // The SDK uses the v3 validation API.
    zod: resolve('node_modules/zod/v3'),
  },
});

// esbuild transpiles without type checking. An older SDK can bundle successfully
// but omit the RPC name or the widget location sent to the host.
const script = outputFiles.find(file => file.path.endsWith('.js'));
for (const name of ['getRemainingCardCounts', 'FlashcardBelowAnswerButtons']) {
  if (!script.text.includes(JSON.stringify(name))) {
    throw new Error(`The bundled SDK is missing ${name}. Check --sdk.`);
  }
}

// Include only the assets served by the marketplace. The SDK loads App.css.
const files = {
  'index.html': Buffer.from(
    '<!doctype html><meta charset="utf-8"><body><script src="index.js"></script></body>',
  ),
  'index.js': script.contents,
  'App.css': outputFiles.find(file => file.path.endsWith('.css')).contents,
  'manifest.json': Buffer.from(JSON.stringify(manifest, null, 2) + '\n'),
  'README.md': readFileSync('README.md'),
  'logo.png': readFileSync('public/logo.png'),
};

mkdirSync('dist', { recursive: true });
for (const [name, contents] of Object.entries(files)) {
  writeFileSync(join('dist', name), contents);
}

if (values.package) {
  writeFileSync('PluginZip.zip', zipSync(files, { mtime: new Date(2000, 0, 1) }));
  console.log('Built PluginZip.zip for RemNote ' + values['min-version'] + ' or later.');
}
