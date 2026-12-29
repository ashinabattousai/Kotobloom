"""Build a small first-paint face from the app's OFL Noto Serif JP.

Python 3.12, fonttools 4.68.0, brotli 1.2.1. Only built-in titles are read.
The complete variable face remains available for all other writing.
"""
from pathlib import Path
import re
from fontTools import subset
from fontTools.ttLib import TTFont

ASSETS = Path(__file__).resolve().parents[1] / "assets"


def main():
    font = TTFont(ASSETS / "font/ja-serif.woff2", recalcTimestamp=False)
    if "Open Font License" not in (font["name"].getDebugName(13) or ""):
        raise ValueError("Expected the bundled OFL face")
    samples = (ASSETS / "shelf-editions.js").read_text(encoding="utf-8")
    original = (ASSETS / "reading-library.js").read_text(encoding="utf-8")
    titles = re.findall(r"^\s*\['([^']+)','[^']+','#[0-9a-f]{6}'", samples, re.M)
    titles += re.findall(r"id:'work-handoff',title:'([^']+)'", original)
    if len(titles) != 10:
        raise ValueError("Update the starter shelf title extraction")
    wanted = set(map(ord, "".join(titles) + " …"))
    if wanted.difference(font.getBestCmap()):
        raise ValueError("Missing characters in source")
    options = subset.Options()
    options.name_IDs = ["*"]
    options.layout_features = ["*"]
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=wanted)
    sub.subset(font)
    target = ASSETS / "font/shelf-serif.woff2"
    font.flavor = "woff2"
    font.save(target)
    print(target.name, len(font.getBestCmap()), "codepoints", target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
