'use strict';

const assert = require('node:assert/strict');
const {parseRecordLyrics, recordLineAt} = require('../assets/record-lyrics');

const lyrics = parseRecordLyrics([
  '\uFEFF[ti:Title]',
  '[offset:-100]',
  '  [00:02.00][00:12.00]<00:02.00>東<00:02.40>京',
  '[00:02.00]Tokyo',
  '[00:04]夜',
  '[00:22.105]<00:22.50>夕<00:22.10>暮れ'
].join('\r\n'));

assert.deepEqual(lyrics.map(line => line.at), [1900, 3900, 11900, 22005]);
assert.equal(lyrics[0].text, '東京');
assert.equal(lyrics[0].translation, 'Tokyo');
assert.deepEqual(lyrics[2].words, [{at:11900,text:'東'},{at:12300,text:'京'}]);
assert.deepEqual(lyrics[3].words, []);
assert.deepEqual(parseRecordLyrics('without a timestamp'), []);
assert.equal(recordLineAt(lyrics, 1899), -1);
assert.equal(recordLineAt(lyrics, 1900), 0);
assert.equal(recordLineAt(lyrics, 10000), 1);
assert.equal(recordLineAt(lyrics, 23000), 3);
console.log('PASS LRC and Enhanced LRC, translations, repeated timestamps, negative offset and seek boundaries');
