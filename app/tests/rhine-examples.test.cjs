'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const rhine = 'src-rhine/com/kotobloom/app/';

test('Android exposes only the real media rooms and no sample player bridge', () => {
 const host = read('src/com/kotobloom/app/MainActivity.java');
 const activity = read(rhine+'RhineActivity.java');
 assert.doesNotMatch(host + activity, /MediaExamples|AudioSource\.EXAMPLES|pauseRhineForExamples/);
 assert.doesNotMatch(read('build-theater.ps1') + read('scripts/package_rhine_preview.py'),
  /MediaExamples|--media-examples|add_examples\(/);
 assert.match(host, /prepareRhineAudio\(/);
 assert.match(activity, /musicBridge\.enqueueCommand\(command\)/);
});
