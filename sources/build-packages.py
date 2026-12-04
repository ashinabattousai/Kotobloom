"""Build deterministic, SHA-256 checked .kotoplug files using only the Python standard library."""
from pathlib import Path
import hashlib
import json
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parent / "outputs" / "正式源"

def read_source(path: Path) -> bytes:
    data = path.read_bytes()
    return data.replace(b"\r\n", b"\n") if path.suffix in {".js", ".json"} else data

def build(folder: str, filename: str, destination: Path = DEST) -> Path:
    source = ROOT / folder
    content = {p.name: read_source(p) for p in sorted(source.iterdir()) if p.is_file()}
    content["files.json"] = json.dumps({"files": {name: hashlib.sha256(data).hexdigest() for name, data in content.items()}}, separators=(",", ":")).encode()
    destination.mkdir(parents=True, exist_ok=True)
    output = destination / filename
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in sorted(content.items()):
            entry = zipfile.ZipInfo(name, date_time=(2026, 11, 29, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(entry, data)
    return output

if __name__ == "__main__":
    if sys.argv[1:] == ["--presets"]:
        destination = ROOT.parent / "app" / "assets" / "source-presets"
        for folder, name in [("incompetech", "incompetech"), ("open-music", "open-music"),
                             ("blender-films", "blender"), ("nasa", "nasa")]:
            print(build(folder, f"{name}.kotoplug", destination))
        (destination / "kakuyomu.js").write_bytes(
            read_source(ROOT / "kakuyomu/upstream.js") + b"\n" + read_source(ROOT / "kakuyomu/compat.js")
        )
        (destination / "wanderinginn.js").write_bytes(read_source(ROOT / "wanderinginn/upstream.js"))
        raise SystemExit(0)
    if len(sys.argv) > 1:
        raise SystemExit("Usage: python sources/build-packages.py [--presets]")
    for folder, filename in [("blender-films", "Blender-完整电影.kotoplug"), ("incompetech", "KevinMacLeod-作者完整音乐.kotoplug")]:
        result = build(folder, filename)
        print(f"{result}: {result.stat().st_size} bytes")
    (DEST / "Kakuyomu-正式书源.js").write_bytes((ROOT / "kakuyomu/upstream.js").read_bytes() + b"\n" + (ROOT / "kakuyomu/compat.js").read_bytes())
    (DEST / "TheWanderingInn-正式书源.js").write_bytes((ROOT / "wanderinginn/upstream.js").read_bytes())
