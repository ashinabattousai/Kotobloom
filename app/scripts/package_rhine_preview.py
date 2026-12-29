"""Add Kotobloom's Android activity and assets to the pinned Rhine Android build."""
import argparse
import copy
import hashlib
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

APP = Path(__file__).resolve().parents[1]
PACKAGE = "com.kotobloom.app.rhinepreview"
VERSION_CODE = 799871
THEATER_VERSION_CODE = 799895
RHINE = "rhine.music.database"
NS = "http://schemas.android.com/apk/res/android"
A = "{" + NS + "}"
ET.register_namespace("android", NS)


def run(*argv):
    subprocess.run([str(arg) for arg in argv], check=True)


def sha(file):
    with file.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def manifest(file, theater=False):
    package = "com.kotobloom.app.theaterpreview" if theater else PACKAGE
    tree = ET.parse(file)
    root = tree.getroot()
    if root.get("package") != RHINE:
        raise ValueError("Unexpected Rhine package")
    root.set("package", package)
    upstream_app = root.find("application")
    host = ET.parse(APP / "AndroidManifest.xml").getroot()
    for element in root.iter():
        name = element.get(A + "name", "")
        if name.startswith("."):
            element.set(A + "name", RHINE + name)
        for key in ("authorities", "permission", "readPermission", "writePermission"):
            value = element.get(A + key, "")
            if value.startswith(RHINE + "."):
                element.set(A + key, package + value[len(RHINE):])
        if element.tag in ("permission", "uses-permission") and name.startswith(RHINE + "."):
            element.set(A + "name", package + name[len(RHINE):])
    entry = upstream_app.find(f"activity/[@{A}name='{RHINE}.MainActivity']")
    for intent in entry.findall("intent-filter"):
        entry.remove(intent)
    entry.set(A + "exported", "false")
    entry.attrib.pop(A + "taskAffinity", None)
    for permission in host.findall("uses-permission"):
        if not any(p.get(A + "name") == permission.get(A + "name") for p in root.findall(permission.tag)):
            root.insert(0, permission)
    root.find("queries").extend(host.find("queries"))
    upstream_app.set(A + "label", "放課後テープ" if theater else "放課後テープ · Rhine")
    upstream_app.set(A + "icon", "@mipmap/kotobloom_launcher")
    upstream_app.set(A + "networkSecurityConfig", "@xml/network_security")
    upstream_app.set(A + "usesCleartextTraffic", "false")
    for component in list(host.find("application")):
        if component.get(A + "name") == ".MainActivity":
            component.set(A + "name", "com.kotobloom.app.RhineActivity")
            component.set(A + "theme", "@style/AppTheme")
            component.set(A + "configChanges", entry.get(A + "configChanges"))
            if not theater:
                component.set(A + "screenOrientation", "portrait")
            component.set(A + "enableOnBackInvokedCallback", "true")
        value = component.get(A + "authorities")
        if value:
            component.set(A + "authorities", value.replace("com.kotobloom.app.", package + "."))
        upstream_app.append(component)
    if len(upstream_app.findall(f".//category/[@{A}name='android.intent.category.LAUNCHER']")) != 1:
        raise ValueError("Expected one Kotobloom launcher")
    tree.write(file, encoding="utf-8", xml_declaration=True)


def add_android_resources(resources):
    for file in (APP / "res").glob("*/*"):
        name = file.name
        if name == "ic_launcher.xml":
            name = "kotobloom_launcher.xml"
        elif file.parent.name.startswith("values"):
            name = "kotobloom_" + name
        target = resources / file.parent.name / name
        if target.exists():
            raise ValueError(f"Resource collision at {target}")
        target.parent.mkdir(exist_ok=True)
        shutil.copyfile(file, target)
    # Match Kotobloom window and splash surfaces during native handoff.
    for file in resources.glob("values*/styles.xml"):
        tree = ET.parse(file)
        for theme in tree.getroot().findall("style"):
            if theme.get("name") not in ("LaunchTheme", "NormalTheme"):
                continue
            for property in ("android:windowBackground", "android:windowSplashScreenBackground"):
                item = theme.find(f"item/[@name='{property}']")
                if item is not None:
                    item.text = "@color/kotobloom_startup"
        tree.write(file, encoding="utf-8", xml_declaration=True)


def resources_info(tool, apk):
    output = subprocess.check_output([tool, "dump", "resources", apk], encoding="utf-8")
    return set(re.findall(r"^    resource (0x[0-9a-f]+) (\S+)", output, re.MULTILINE))


# Private still wallpaper files are opt-in for a local build. Keep the normal
# distribution free of personal images, even when inputs/ is populated.
WALLPAPERS = ("p5-joker", "p5-time", "p5-makoto", "p5-futaba",
              "p3-hero", "p3-aigis", "p3-party", "p3-school")


def add_examples(result, page, folder):
    if page.count(b"</body>") != 1 or page.count(b"</head>") != 1:
        raise ValueError("Cannot locate preview script entry points")
    preview = page.replace(b"<html ", b'<html data-media-examples="examples/" data-example-room ', 1)
    preview = preview.replace(b"</head>", b'<link rel="stylesheet" href="examples/media.css"></head>')
    preview = preview.replace(b"</body>", b'<script src="examples/media.js"></script></body>')
    result.writestr("assets/examples.html", preview, compress_type=ZIP_DEFLATED)
    for name in ("media.css", "media.js"):
        result.write(Path(__file__).parent / "persona-preview" / name, "assets/examples/" + name, ZIP_DEFLATED)
    for stem in ("en-travel", "ja-culture"):
        for suffix in (".mp4", ".png"):
            path = folder / (stem + suffix)
            if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size < 4 * 1024 * 1024:
                raise ValueError(f"Missing or unsupported example {path.name}")
            result.write(path, "assets/examples/" + path.name, ZIP_STORED)


def merge(rhine, shell, resources, dest, flutter, renderer, wallpapers=None, examples=None):
    with ZipFile(rhine) as player, ZipFile(shell) as host, ZipFile(resources) as res, ZipFile(dest, "w") as result:
        names = set()

        def put(source, info, name):
            if name in names:
                raise ValueError(f"Duplicate APK entry {name}")
            target = copy.copy(info)
            target.filename = name
            # Android can map these fonts directly instead of inflating 26 MiB at entry.
            if flutter and name.startswith("assets/flutter_assets/Assets/fonts/") and name.endswith((".otf", ".ttf")):
                target.compress_type = ZIP_STORED
            with source.open(info) as src, result.open(target, "w") as out:
                shutil.copyfileobj(src, out, 256 * 1024)
            names.add(name)

        for info in player.infolist():
            name = info.filename
            if name.startswith("res/") or name in ("resources.arsc", "AndroidManifest.xml"):
                continue
            if re.fullmatch(r"META-INF/(?:MANIFEST\.MF|[^/]+\.(?:SF|RSA|DSA|EC))", name, re.I):
                continue
            if flutter and name == "lib/arm64-v8a/libapp.so":
                result.write(flutter, name)
                names.add(name)
                continue
            if name.startswith(("lib/arm64-v8a/libQt6", "lib/arm64-v8a/libplugins_",
                                "lib/arm64-v8a/libqml_Qt", "lib/arm64-v8a/libRhineMusicDatabase")):
                continue
            put(player, info, name)
        for info in res.infolist():
            put(res, info, info.filename.replace("\\", "/"))
        dex = 1 + sum(bool(re.fullmatch(r"classes\d*\.dex", name)) for name in names)
        for info in host.infolist():
            name = info.filename
            if name == "classes.dex":
                put(host, info, f"classes{dex}.dex")
            elif (wallpapers or examples) and name == "assets/index.html":
                page = host.read(info)
                if page.count(b"<html ") != 1:
                    raise ValueError("Missing HTML root in the Android shell")
                if wallpapers:
                    page = page.replace(b"<html ", b'<html data-persona-wallpapers="wallpapers/" ', 1)
                if examples:
                    add_examples(result, page, examples)
                    page = page.replace(b"<html ", b"<html data-has-examples ", 1)
                result.writestr(name, page, compress_type=ZIP_DEFLATED)
                names.add(name)
            elif name.startswith("assets/") and not name.startswith("assets/vendor/rhine/"):
                put(host, info, name)
        if wallpapers:
            for image in WALLPAPERS:
                path = wallpapers / (image + ".jpg")
                if path.is_symlink() or not path.is_file() or path.stat().st_size > 16 * 1024 * 1024:
                    raise ValueError(f"Missing or unsupported local wallpaper {image}")
                with path.open("rb") as source:
                    if source.read(3) != b"\xff\xd8\xff":
                        raise ValueError(f"Expected a JPEG wallpaper for {image}")
                result.write(path, "assets/wallpapers/" + path.name, ZIP_STORED)
        result.write(renderer / "librecord.so", "lib/arm64-v8a/librecord.so", ZIP_STORED)
        for file in ("rack.bin", "case.bin", "archive-baked-surface.bin", "archive-baked-light.bin"):
            result.write(renderer / "record" / file, "assets/record/" + file, ZIP_STORED)
        notices = APP / "licenses/rhine"
        for file in notices.iterdir():
            result.write(file, "assets/licenses/rhine/" + file.name, ZIP_DEFLATED)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("artifact", "apktool", "shell", "sdk", "signing", "work", "output"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--flutter-library", type=Path, required=True)
    parser.add_argument("--renderer", type=Path)
    parser.add_argument("--media-examples", type=Path, help="Optional local preview clips")
    parser.add_argument("--personal-wallpapers", type=Path, help="Include local wallpaper images for personal use only")
    parser.add_argument("--record-library", type=Path, help="Rebuilt GLES renderer for the wide layout")
    parser.add_argument("--theater-base", type=Path, help="Reuse the verified 799871 record models in Theater Preview")
    args = parser.parse_args()
    if args.theater_base:
        if not args.record_library:
            parser.error("--theater-base requires --record-library")
        if sha(args.theater_base) != "84009970c11a45601ca07905861ea709517b529c95d2a1ffdbc0551185de6ae0":
            raise ValueError("Expected Kotobloom-Rhine-Native-799871.apk")
    elif not args.renderer:
        parser.error("Supply --renderer, or --theater-base with --record-library")
    version = THEATER_VERSION_CODE if args.theater_base else VERSION_CODE
    if sha(args.artifact) != "12697ed01368429bbc74c51175c8ba291f2843e6cf300c1f57719a0db002221d":
        raise ValueError("Unexpected upstream build SHA-256")
    if sha(args.apktool) != "dbf930b076c6b9be08d57c449cacefc3bdd6b71ebd59b3066fc0e1f5b14f9423":
        raise ValueError("Unexpected Apktool SHA-256")
    args.work.mkdir(parents=True, exist_ok=True)
    bt = args.sdk / "build-tools/35.0.0"
    platform = args.sdk / "platforms/android-36/android.jar"
    if not platform.is_file():
        platform = args.sdk / "platforms/android-36.1/android.jar"
    aapt = bt / "aapt2.exe"
    align = bt / "zipalign.exe"
    signer = bt / "lib/apksigner.jar"
    with tempfile.TemporaryDirectory(dir=args.work, prefix="package-") as tmp:
        stage = Path(tmp)
        upstream = stage / "upstream.apk"
        with ZipFile(args.artifact) as archive:
            [entry] = [x for x in archive.infolist() if x.filename.endswith(".apk")]
            with archive.open(entry) as src, upstream.open("wb") as dst:
                shutil.copyfileobj(src, dst)
        decoded = stage / "decoded"
        run("java", "-jar", args.apktool, "d", "-s", "--no-assets", "-p", stage / "framework", "-o", decoded, upstream)
        if args.theater_base:
            args.renderer = stage / "renderer"
            (args.renderer / "record").mkdir(parents=True)
            with ZipFile(args.theater_base) as base:
                shutil.copyfile(args.record_library, args.renderer / "librecord.so")
                for name in base.namelist():
                    if re.fullmatch(r"assets/record/[\w-]+\.bin", name):
                        (args.renderer / "record" / Path(name).name).write_bytes(base.read(name))
        manifest(decoded / "AndroidManifest.xml", bool(args.theater_base))
        add_android_resources(decoded / "res")
        run(aapt, "compile", "--legacy", "--dir", decoded / "res", "-o", stage / "res.zip")
        res = stage / "resources.apk"
        run(aapt, "link", "--no-auto-version", "--no-resource-deduping", "--no-resource-removal",
            "--min-sdk-version", 28, "--target-sdk-version", 36, "--version-code", version,
            "--version-name", f"0.{version // 1000}.{version % 1000:03d}", "-I", platform,
            "--manifest", decoded / "AndroidManifest.xml", "-o", res, stage / "res.zip")
        if not resources_info(aapt, upstream) <= resources_info(aapt, res):
            raise ValueError("Rhine resource IDs changed during packaging")
        unsigned, aligned, signed = (stage / name for name in ("unsigned.apk", "aligned.apk", "signed.apk"))
        merge(upstream, args.shell, res, unsigned, args.flutter_library, args.renderer, args.personal_wallpapers, args.media_examples)
        run(align, "-P", 16, 4, unsigned, aligned)
        run("java", "-jar", signer, "sign", "--ks", args.signing / "kotobloom.p12",
            "--ks-pass", "file:" + str((args.signing / "keystore-password.txt").resolve()),
            "--ks-key-alias", "kotobloom", "--v1-signing-enabled", "false", "--out", signed, aligned)
        run("java", "-jar", signer, "verify", signed)
        run(align, "-c", "-P", 16, 4, signed)
        shutil.copyfile(signed, args.output)


if __name__ == "__main__":
    main()
