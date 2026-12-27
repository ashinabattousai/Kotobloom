"""Check the optional APK assets without private images or a signing key."""
from itertools import product
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

app = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(app / "scripts"))
from package_rhine_preview import WALLPAPERS, merge


with TemporaryDirectory() as folder:
    root = Path(folder)
    (root / "record").mkdir()
    (root / "librecord.so").touch()
    for name in ("rack.bin", "case.bin", "archive-baked-surface.bin", "archive-baked-light.bin"):
        (root / "record" / name).touch()
    for name in WALLPAPERS:
        (root / (name + ".jpg")).write_bytes(b"\xff\xd8\xff")
    for stem, suffix in product(("en-travel", "ja-culture"), (".png", ".mp4")):
        (root / (stem + suffix)).write_bytes(b"fixture")
    with ZipFile(root / "empty.zip", "w"):
        pass
    with ZipFile(root / "shell.zip", "w") as shell:
        shell.write(app / "assets/index.html", "assets/index.html")

    for wallpapers, examples in product((None, root), repeat=2):
        merge(root / "empty.zip", root / "shell.zip", root / "empty.zip",
              root / "app.apk", None, root, wallpapers, examples)
        with ZipFile(root / "app.apk") as apk:
            index = apk.read("assets/index.html")
            assert (b"data-persona-wallpapers" in index) == bool(wallpapers)
            assert sum(p.startswith("assets/wallpapers/") for p in apk.namelist()) == (8 if wallpapers else 0)
            assert (b"data-has-examples" in index) == bool(examples)
            assert ("assets/examples.html" in apk.namelist()) == bool(examples)
            assert sum(p.startswith("assets/examples/") for p in apk.namelist()) == (6 if examples else 0)
            if examples:
                room = apk.read("assets/examples.html")
                assert b"data-example-room" in room and b"data-has-examples" not in room
                assert (b"data-persona-wallpapers" in room) == bool(wallpapers)
print("All four wallpaper / media packaging combinations passed.")
