"""Build deterministic, SHA-256 checked .kotoplug files using only the Python standard library."""
from pathlib import Path
import hashlib
import json
import runpy
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
DEST = ROOT.parent / "outputs" / "正式源"

def read_source(path: Path) -> bytes:
    data = path.read_bytes()
    return data.replace(b"\r\n", b"\n") if path.suffix in {".js", ".json"} else data

def plugin_contents(folder: str) -> dict:
    source = ROOT / folder
    content = {name: read_source(source / name) for name in ("main.js", "manifest.json")}
    content["files.json"] = json.dumps({"files": {name: hashlib.sha256(data).hexdigest() for name, data in content.items()}}, separators=(",", ":")).encode()
    return content


def build(folder: str, filename: str, destination: Path = DEST) -> Path:
    content = plugin_contents(folder)
    destination.mkdir(parents=True, exist_ok=True)
    output = destination / filename
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in sorted(content.items()):
            entry = zipfile.ZipInfo(name, date_time=(2026, 11, 29, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(entry, data)
    return output

PLUGIN_PRESETS = {
    "archive-audio": "archive-audio",
    "incompetech": "incompetech", "open-music": "open-music",
}
BOOK_PRESETS = {
    "sf": ["sf/main.js"], "narou": ["narou/main.js"], "cite": ["cite/main.js"],
    "kakuyomu": ["kakuyomu/upstream.js", "kakuyomu/compat.js"],
    "wanderinginn": ["wanderinginn/upstream.js"],
}


def matches_plugin(path: Path, expected: dict) -> bool:
    # Compare payloads rather than compressed bytes across zlib versions.
    try:
        with zipfile.ZipFile(path) as archive:
            return (sorted(archive.namelist()) == sorted(expected)
                    and json.loads(archive.read("files.json")) == json.loads(expected["files.json"])
                    and all(archive.read(name) == expected[name] for name in ("main.js", "manifest.json")))
    except (OSError, zipfile.BadZipFile, ValueError):
        return False


def sync_presets(destination: Path, check: bool) -> None:
    stale = []
    if not check:
        destination.mkdir(parents=True, exist_ok=True)
    expected = {name + ".kotoplug" for name in PLUGIN_PRESETS}
    expected.update(name + ".js" for name in BOOK_PRESETS)
    unexpected = sorted(p.name for p in destination.iterdir()
                        if p.suffix in {".js", ".kotoplug"} and p.name not in expected) if destination.exists() else []
    if unexpected:
        raise SystemExit("Unregistered preset files: " + ", ".join(unexpected))
    for key, folder in PLUGIN_PRESETS.items():
        path = destination / (key + ".kotoplug")
        if not matches_plugin(path, plugin_contents(folder)):
            if check:
                stale.append(path.name)
            else:
                build(folder, path.name, destination)
    for key, files in BOOK_PRESETS.items():
        path = destination / (key + ".js")
        data = b"\n".join(read_source(ROOT / name) for name in files)
        if not path.is_file() or read_source(path) != data:
            if check:
                stale.append(path.name)
            else:
                path.write_bytes(data)
    # Only ship the public, declarative fields understood by the native adapters.
    extract = runpy.run_path(str(ROOT / "import-legado.py"))["extract"]
    web = extract(json.loads(read_source(ROOT / "web-novel" / "bookSource.json")))
    if [s["base"] for s in web] != ["https://m.qidian.com/", "https://www.biquge7.xyz/"]:
        raise ValueError("Missing or unsupported web novel rule")
    catalog = destination.parent / "web-novel-sources.json"
    data = (json.dumps(web, ensure_ascii=False, indent=2) + "\n").encode()
    if not catalog.is_file() or read_source(catalog) != data:
        if check:
            stale.append(catalog.name)
        else:
            catalog.write_bytes(data)
    rules = []
    for file in sorted((ROOT / "anime").glob("*.json"), key=lambda p: p.name.lower()):
        rule = json.loads(read_source(file))
        if rule["name"] != file.stem or not rule["baseURL"].startswith("https://") or not 1 <= int(rule["api"]) <= 10:
            raise ValueError(f"Invalid anime rule in {file.name}")
        rules.append(rule)
    if not rules:
        raise ValueError("Missing anime sources")
    snapshot = destination.parent / "kazumi-rules.json"
    packed = json.dumps(rules, ensure_ascii=False, separators=(",", ":")).encode()
    if len(packed) > 500000:
        raise ValueError("Anime rule snapshot exceeds the Android reader limit")
    if not snapshot.exists() or read_source(snapshot).strip() != packed:
        if check:
            stale.append(snapshot.name)
        else:
            snapshot.write_bytes(packed + b"\n")
    if stale:
        raise SystemExit("Outdated or missing presets: " + ", ".join(stale))
    print(f"Synced {len(BOOK_PRESETS)} book sources, {len(web)} web novel sources, {len(PLUGIN_PRESETS)} music plugins and {len(rules)} anime rules")


if __name__ == "__main__":
    if sys.argv[1:] in (["--presets"], ["--check-presets"]):
        sync_presets(ROOT.parent / "app" / "assets" / "source-presets", sys.argv[1] == "--check-presets")
        raise SystemExit(0)
    if len(sys.argv) > 1:
        raise SystemExit("Usage: python sources/build-packages.py [--presets|--check-presets]")
    for folder, filename in [("archive-audio", "Internet-Archive.kotoplug"), ("open-music", "Open-Music-Archive.kotoplug"), ("incompetech", "KevinMacLeod-作者完整音乐.kotoplug")]:
        result = build(folder, filename)
        print(f"{result}: {result.stat().st_size} bytes")
    (DEST / "Kakuyomu-正式书源.js").write_bytes((ROOT / "kakuyomu/upstream.js").read_bytes() + b"\n" + (ROOT / "kakuyomu/compat.js").read_bytes())
    (DEST / "TheWanderingInn-正式书源.js").write_bytes((ROOT / "wanderinginn/upstream.js").read_bytes())
