"""Verify the ZIP structure and bundled assets of a Kotobloom APK."""

import argparse
import hashlib
import gzip
import lzma
import json
from pathlib import Path
import re
import struct
import zipfile


def expected_assets(assets):
    expected = {
        "assets/" + path.relative_to(assets).as_posix(): path.read_bytes()
        for path in assets.rglob("*") if path.is_file()
    }
    if "assets/book-data.js" in expected or any(name.lower().endswith(".pdf") for name in expected):
        raise ValueError("Unexpected bundled book asset")
    expected.pop("assets/word-knowledge-data.js", None)
    expected = {name: content for name, content in expected.items() if not name.startswith("assets/audio/")}

    def inline_style(match):
        content = expected.pop("assets/" + match[1].decode())
        return b"@layer " + match[2] + b" {\n" + content + b"\n}"

    css = "assets/cassette.css"
    expected[css] = re.sub(rb'^@import url\("([a-z-]+\.css)"\) layer\(([a-z-]+)\);',
                           inline_style, expected[css], flags=re.M)
    if re.search(rb"^\s*@import\b", expected[css], re.M):
        raise ValueError("Unbundled stylesheet import in cassette.css")

    index = "assets/index.html"
    region = re.compile(rb"<!-- app-runtime:start -->(.*?)<!-- app-runtime:end -->", re.S)
    scripts = region.search(expected[index])
    if scripts is None:
        raise ValueError("Missing runtime script region in index.html")
    runtime = [b"'use strict';\n"]
    for name in re.findall(rb'<script src="([a-z0-9-]+\.js)"></script>', scripts[1]):
        source = "assets/" + name.decode()
        runtime.extend((b"\n// " + name + b"\n", expected.pop(source), b"\n;\n"))
    expected[index] = region.sub(b'<script src="app-runtime.js"></script>', expected[index], count=1)
    expected["assets/app-runtime.js"] = b"".join(runtime)
    tokenizer = "assets/book-tokenizer/kuromoji.js"
    marker = b"var arraybuffer = this.response;"
    if expected[tokenizer].count(marker) != 1:
        raise ValueError("Unexpected Kuromoji loader")
    expected[tokenizer] = expected[tokenizer].replace(marker, marker + b"\n"
        b"        if (xhr.getResponseHeader('X-Kotobloom-Dictionary') === 'raw') {\n"
        b"            callback(null, arraybuffer);\n"
        b"            return;\n"
        b"        }")
    return expected


def verify(apk, assets):
    expected = expected_assets(assets)
    dictionaries = {}
    for name in list(expected):
        if name == "assets/online-books/definitions-v1.sqlite.gz" or re.fullmatch(r"assets/book-tokenizer/dict/[a-z_]+\.dat\.gz", name):
            dictionaries[name[:-3] + ".xz"] = gzip.decompress(expected.pop(name))
    with zipfile.ZipFile(apk) as archive, apk.open("rb") as raw:
        damaged = archive.testzip()
        if damaged:
            raise ValueError(f"Invalid ZIP checksum: {damaged}")
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise ValueError("Duplicate ZIP entry")
        for entry in archive.infolist():
            if "\\" in entry.filename:
                raise ValueError(f"Invalid ZIP path: {entry.filename}")
            raw.seek(entry.header_offset)
            header = struct.unpack("<4s5H3I2H", raw.read(30))
            encoding = "utf-8" if header[2] & 0x800 else "cp437"
            if header[0] != b"PK\x03\x04" or raw.read(header[-2]).decode(encoding) != entry.filename:
                raise ValueError(f"Mismatched ZIP header: {entry.filename}")
        packaged = {name for name in names if name.startswith("assets/") and not name.endswith("/")}
        expected_names = expected.keys() | dictionaries.keys()
        if packaged != expected_names:
            raise ValueError(f"Missing assets: {sorted(expected_names - packaged)}. "
                             f"Unexpected assets: {sorted(packaged - expected_names)}.")
        for name, content in expected.items():
            if archive.read(name) != content:
                raise ValueError(f"APK asset differs from source: {name}")
        for name, content in dictionaries.items():
            if lzma.decompress(archive.read(name)) != content:
                raise ValueError(f"APK dictionary differs from source: {name}")
    digest = hashlib.sha256()
    with apk.open("rb") as content:
        for chunk in iter(lambda: content.read(1024 * 1024), b""):
            digest.update(chunk)
    return {"apk": str(apk), "bytes": apk.stat().st_size, "sha256": digest.hexdigest(), "verifiedAssets": len(expected) + len(dictionaries)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    args = parser.parse_args()
    source_assets = Path(__file__).resolve().parents[1] / "assets"
    print(json.dumps(verify(args.apk.resolve(strict=True), source_assets), ensure_ascii=False, indent=2))
