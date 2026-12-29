"""Recreate the six original, non-musical UI transients with Python 3.11+."""
import argparse
import math
from pathlib import Path
import random
import struct
import wave

SAMPLE_RATE = 44100
ROOT = Path(__file__).resolve().parents[1] / "assets" / "ui-cues"
LENGTHS = {"p5r": (70, 133, 104), "p3r": (96, 168, 127)}
EVENTS = ("tap", "switch", "back")


def render(theme, index):
    # Seed each gesture separately so that variations are independent.
    rng = random.Random(503 + 11 * index + int(theme[1]))
    length = round(LENGTHS[theme][index] * SAMPLE_RATE / 1000)
    low = band = last = previous = 0.0
    samples = []
    for frame in range(length):
        t = frame / SAMPLE_RATE
        noise = rng.uniform(-1, 1)
        low += .18 * (noise - low)
        band += .57 * (noise - band)
        rasp = band - low
        if theme == "p5r":
            # A dry paper edge, a short spring and a second latch.
            lag = (.011, .036, .018)[index]
            snap = max(0, t - lag)
            bite = math.exp(-t * 340) + (0 if t < lag else .68 * math.exp(-snap * 230))
            rub = (.23, .76, .48)[index] * math.exp(-t * (54, 27, 35)[index])
            thud = math.sin(math.tau * (360 - 1960*t) * t) * math.exp(-t * 133)
            gate = 1 + .28 * math.sin(670*t + 8100*t*t)
            x = rasp * (bite * 1.2 + rub * gate) + thud * .26 + low * rub * .4
            if index == 2:
                x += low * (1.3 * math.exp(-45*t))
        else:
            # A tiny water impact with an inharmonic glass resonance.
            drift = (630, 930, -850)[index]
            phase = math.tau * ((1140, 865, 1380)[index]*t + drift*(t-.017*(1-math.exp(-t/.017))))
            crystal = math.sin(phase) * .48 + math.sin(2.314*phase) * .19 * math.exp(-50*t)
            attack = 1 - math.exp(-t * 1450)
            decay = math.exp(-t * (60, 33, 46)[index])
            x = attack * (crystal * decay + rasp * .61 * math.exp(-t * 260))
            x += low * .28 * (1+index*.5) * math.exp(-t * 42)
        # Remove DC offset and leave a short ramp on each side of the clip.
        sample = x - previous + .992 * last
        previous, last = x, sample
        samples.append(sample * min(1, frame/20, (length-1-frame)/210))
    rms = math.sqrt(sum(v*v for v in samples) / length)
    gain = min(.70 / max(map(abs, samples)), .107 / rms)
    return struct.pack("<%dh" % length, *(round(v * gain * 32767) for v in samples))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if not args.check:
        ROOT.mkdir(exist_ok=True)
    for theme in LENGTHS:
        for index, event in enumerate(EVENTS):
            pcm = render(theme, index)
            path = ROOT / f"{theme}-{event}.wav"
            if args.check:
                with wave.open(str(path), "rb") as sound:
                    assert (sound.getnchannels(), sound.getsampwidth(), sound.getframerate()) == (1, 2, SAMPLE_RATE)
                    assert sound.readframes(sound.getnframes()) == pcm, path
            else:
                with wave.open(str(path), "wb") as sound:
                    sound.setparams((1, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
                    sound.writeframes(pcm)
            print(path.name, LENGTHS[theme][index], "ms")


if __name__ == "__main__":
    main()
