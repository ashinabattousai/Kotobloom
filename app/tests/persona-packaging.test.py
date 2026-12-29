"""Check the optional APK assets without private images or a signing key."""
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
    # A private build may share the directory with old preview files.
    for name in ("en-travel.mp4", "ja-culture.mp4", "en-travel.png", "ja-culture.png"):
        (root / name).write_bytes(b"fixture")
    with ZipFile(root / "empty.zip", "w"):
        pass
    with ZipFile(root / "shell.zip", "w") as shell:
        shell.write(app / "assets/index.html", "assets/index.html")

    for wallpapers in (None, root):
        merge(root / "empty.zip", root / "shell.zip", root / "empty.zip",
              root / "app.apk", None, root, wallpapers)
        with ZipFile(root / "app.apk") as apk:
            index = apk.read("assets/index.html")
            assert (b"data-persona-wallpapers" in index) == bool(wallpapers)
            assert sum(p.startswith("assets/wallpapers/") for p in apk.namelist()) == (8 if wallpapers else 0)
            assert b"data-has-examples" not in index
            assert b"data-media-examples" not in index
            assert not any(p.startswith("assets/examples/") or p == "assets/examples.html"
                           for p in apk.namelist())
            assert not any(p.endswith((".mp4", ".png")) for p in apk.namelist())
print("Android builds exclude the demo with and without private wallpapers.")
