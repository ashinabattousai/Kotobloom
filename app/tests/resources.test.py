"""Validate packaged study datasets and fully decode every bundled Ogg."""
import json
from pathlib import Path
import re
import subprocess

import numpy as np
import soundfile as sf


assets = Path(__file__).resolve().parents[1] / "assets"
read_study_resources = """
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({window: {}});
for (const file of ['data.js', 'daily.js', 'lexicon.js', 'lesson-audio.js']) {
  vm.runInContext(fs.readFileSync(path.join(process.argv[1], file), 'utf8'), context);
}
const {LESSONS, DAILY_SCENES, DAILY_PHRASES, DAILY_CARDS, WORDS, LEXICON} = context.window;
console.log(JSON.stringify({
  LESSONS, DAILY_SCENES, DAILY_PHRASES, DAILY_CARDS, WORDS, LEXICON,
  bundled: vm.runInContext('[...bundledLessonIds]', context)
}));
"""
data = json.loads(subprocess.check_output(
    ["node", "-e", read_study_resources, str(assets)], encoding="utf-8"
))

lesson_ids = [lesson["id"] for lesson in data["LESSONS"]]
bundled_ids = data["bundled"]
assert len(lesson_ids) == len(set(lesson_ids)) == 12, lesson_ids
assert set(bundled_ids) == set(lesson_ids), bundled_ids
assert all(re.fullmatch(r"(en|ja)-[a-z0-9-]+", name) for name in bundled_ids)

expected_audio = {assets / "lesson-audio" / f"{name}.ogg" for name in bundled_ids}
packaged_audio = set(assets.rglob("*.ogg"))
assert packaged_audio == expected_audio, {
    "missing": sorted(str(path.relative_to(assets)) for path in expected_audio - packaged_audio),
    "unreferenced": sorted(str(path.relative_to(assets)) for path in packaged_audio - expected_audio),
}

for clip in sorted(packaged_audio):
    with sf.SoundFile(clip) as audio:
        assert audio.format == "OGG" and audio.samplerate == 24000 and audio.channels == 1, clip.name
        samples = audio.read()
        assert len(samples) > audio.samplerate * 0.15, clip.name
        assert np.isfinite(samples).all() and np.abs(samples).max() > 0.001, clip.name

assert len(data["DAILY_SCENES"]) == 12
assert len(data["DAILY_PHRASES"]) == 120
assert len(data["DAILY_CARDS"]) == 240
assert len(data["LEXICON"]) == 5593
cards = data["DAILY_CARDS"] + data["WORDS"] + data["LEXICON"]
assert len(cards) == len({card["id"] for card in cards})
for scene in data["DAILY_SCENES"]:
    assert sum(phrase["scene"] == scene["id"] for phrase in data["DAILY_PHRASES"]) == 10, scene["id"]
for phrase in data["DAILY_PHRASES"]:
    assert all(phrase.get(key) for key in ("zh", "en", "ja", "reading", "note")), phrase["id"]

print(f"PASS: {len(packaged_audio)} fully decoded Ogg files, {len(cards)} unique cards, "
      f"and {len(data['DAILY_PHRASES'])} daily phrases")
