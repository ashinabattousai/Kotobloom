param(
    [Parameter(Mandatory)][string]$RhineSource,
    [Parameter(Mandatory)][string]$Flutter,
    [Parameter(Mandatory)][string]$Artifact,
    [Parameter(Mandatory)][string]$Apktool,
    [Parameter(Mandatory)][string]$Sdk,
    [Parameter(Mandatory)][string]$Work,
    [string]$Jdk = $env:JAVA_HOME,
    [string]$SigningDirectory = (Join-Path $PSScriptRoot 'signing/rhine-preview'),
    [string]$NdkVersion = '28.2.13676358',
    [string]$Output = (Join-Path $PSScriptRoot '../outputs/Kotobloom-Rhine-Native-preview.apk')
)

$ErrorActionPreference = 'Stop'
$Flutter = (Resolve-Path -LiteralPath $Flutter).Path
$RhineSource = (Resolve-Path -LiteralPath $RhineSource).Path
$Work = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Work)
if (!$Jdk) { $Jdk = Split-Path (Split-Path (Get-Command javac).Source) }
$signing = (Resolve-Path -LiteralPath $SigningDirectory).Path
$renderer = Join-Path $Work 'renderer'
& py -3 (Join-Path $PSScriptRoot 'scripts/build_record_assets.py') $RhineSource (Join-Path $renderer 'record')
if ($LASTEXITCODE) { throw 'Record mesh export failed' }
$clang = Join-Path $Sdk "ndk/$NdkVersion/toolchains/llvm/prebuilt/windows-x86_64/bin/clang++.exe"
& $clang --target=aarch64-linux-android28 -std=c++17 -O3 -fvisibility=hidden -fPIC -shared -static-libstdc++ '-Wl,-z,max-page-size=16384' '-Wl,--gc-sections' '-Wl,--no-undefined' -s (Join-Path $PSScriptRoot 'native/record/record.cpp') -o (Join-Path $renderer 'librecord.so') -landroid -llog -lGLESv3
if ($LASTEXITCODE) { throw 'Record GLES build failed' }
$shell = Join-Path $Work 'kotobloom-shell.apk'
$flutterBuild = Join-Path $Work 'flutter-aot'
$env:ANDROID_HOME = (Resolve-Path -LiteralPath $Sdk).Path
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

& py -3 (Join-Path $PSScriptRoot 'scripts/localize_rhine.py') $RhineSource
if ($LASTEXITCODE -ne 0) { throw 'Rhine source localization failed.' }
Push-Location $RhineSource
try {
    & $Flutter pub get --enforce-lockfile
    if ($LASTEXITCODE -ne 0) { throw 'Flutter dependencies failed.' }
    & $Flutter assemble "--output=$flutterBuild" '-dTargetFile=lib/main.dart' '-dTargetPlatform=android-arm64' '-dBuildMode=release' '-dAndroidArchs=android-arm64' android_aot_bundle_release_android-arm64
    if ($LASTEXITCODE -ne 0) { throw 'Flutter release AOT build failed.' }
} finally {
    Pop-Location
}

& (Join-Path $PSScriptRoot 'build.ps1') -Sdk $Sdk -Jdk $Jdk -MusicPreview -EmbeddedRhine -Work (Join-Path $Work 'shell') -Output $shell -SigningDirectory $signing
& py -3 (Join-Path $PSScriptRoot 'scripts/package_rhine_preview.py') --artifact $Artifact --apktool $Apktool --shell $shell --sdk $Sdk --work $Work --signing $signing --flutter-library (Join-Path $flutterBuild 'arm64-v8a/app.so') --output $Output --renderer $renderer
if ($LASTEXITCODE -ne 0) { throw 'Kotobloom and Rhine packaging failed.' }
