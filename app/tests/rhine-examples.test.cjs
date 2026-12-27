'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const rhine = 'src-rhine/com/kotobloom/app/';

test('media examples request an independent, idempotent pause on the embedded player', () => {
 const host = read('src/com/kotobloom/app/MainActivity.java');
 const activity = read(rhine+'RhineActivity.java');
 const bridge = read(rhine+'RhineMusicBridge.java');
 const dart = read('resources/rhine/kotobloom-catalog.dart.inc');
 assert.match(host,/pauseRhineForExamples\(\);\s*mediaExamples\.show\(/);
 // Settings may hide the playback island. Do not initialize a new player.
 assert.match(activity,/void pauseRhineForExamples\(\)\s*\{[^{}]*if \(musicBridge != null\) musicBridge\.requestPause\(\);/);
 const pause = bridge.match(/synchronized void requestPause\(\)\s*\{([^{}]+)\}/)[1];
 assert.match(pause,/requested = "";\s*commands\.clear\(\);\s*commands\.addLast\("pause"\);\s*commandRevision\+\+;/);
 assert.match(bridge,/if \("pause"\.equals\(commands\.peekFirst\(\)\)\) commands\.removeFirst\(\);\s*requested = id;/);
 assert.match(dart,/if \(entry\['command'\] == 'pause'\) await pause\(\);\s*_commandRevision = seq;/);
});
