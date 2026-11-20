"""Convert the two local Adobe OFL Noto JP faces into offline study fonts."""
import argparse
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont


SOURCE = (
    ("NotoSansJP-VF.ttf", "sans"),
    ("NotoSerifJP-VF.ttf", "serif"),
)
OUTPUT = Path(__file__).resolve().parents[1] / "assets/font"
LATIN = "U+0020-024F,U+0250-02FF,U+0300-036F,U+1D00-1DBF,U+1E00-1EFF,U+2000-206F,U+20A0-20CF,U+2100-214F"
JAPANESE = "U+0020-007E,U+2000-206F,U+3000-30FF,U+31F0-31FF,U+FF00-FFEF"


def jis_characters():
    for high in (*range(0x81, 0xA0), *range(0xE0, 0xF0)):
        for low in range(0x40, 0xFD):
            try:
                yield ord(bytes((high, low)).decode("shift_jis"))
            except UnicodeDecodeError:
                continue


def convert(source, output, unicode_points):
    font = TTFont(source)
    if "Open Font License" not in (font["name"].getDebugName(13) or ""):
        raise ValueError(f"Expected the OFL edition of {source.name}")
    options = subset.Options()
    options.name_IDs = ["*"]
    options.flavor = "woff2"
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=unicode_points)
    subsetter.subset(font)
    font = instantiateVariableFont(font, {"wght": (400, 700)}, inplace=True)
    font.flavor = "woff2"
    font.save(output)
    print(f"{output.name}: {len(font.getBestCmap())} characters, {output.stat().st_size:,} bytes")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font-dir", type=Path, default=Path("C:/Windows/Fonts"))
    arguments = parser.parse_args()
    for filename, style in SOURCE:
        original = arguments.font_dir / filename
        convert(original, OUTPUT / f"ja-{style}.woff2", set(jis_characters()) | set(subset.parse_unicodes(JAPANESE)))
        convert(original, OUTPUT / f"en-{style}.woff2", subset.parse_unicodes(LATIN))


if __name__ == "__main__":
    main()
