'use strict';

const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

const directory = join(__dirname, '../tests');
const names = process.argv.slice(2);
const suites = names.length ? names : readdirSync(directory).filter(name => name.endsWith('.test.cjs')).sort();
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...suites.map(name => join(directory, name))], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
