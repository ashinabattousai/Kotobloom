'use strict';

const { createHash } = require('node:crypto');
const { readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const assets = join(__dirname, '../assets');
const directory = join(assets, 'licenses');
const sources = JSON.parse(readFileSync(join(directory, 'data-sources.json'), 'utf8'));
const files = readdirSync(assets).filter(file => file.endsWith('-data.js'));
for (const file of files) {
  if (!Object.hasOwn(sources, file)) throw new Error('Missing licensing metadata for ' + file);
}

const entries = Object.keys(sources).sort().map(file => ({
  path: file,
  ...sources[file],
  sha256: createHash('sha256').update(readFileSync(join(assets, file))).digest('hex')
}));
const manifest = { version: 1, notice: 'NOTICE.md', entries, onlineSources: [
  { provider:'Open Food Facts', license:'ODbL-1.0', url:'https://world.openfoodfacts.org/terms-of-use', redistribution:'online queries and user-selected diary snapshots' }
] };
writeFileSync(join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
