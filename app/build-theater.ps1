param(
    [Parameter(Mandatory)][string]$Sdk,
    [Parameter(Mandatory)][string]$Ndk,
    [Parameter(Mandatory)][string]$Artifact,
    [Parameter(Mandatory)][string]$Apktool,
    [Parameter(Mandatory)][string]$SigningDirectory,
    [Parameter(Mandatory)][string]$FlutterLibrary,
    [string]$Base = (Join-Path $PSScriptRoot '../outputs/Kotobloom-Rhine-Native-799871.apk'),
    [string]$PersonalWallpapers,
    [string]$MediaExamples,
    [string]$Python = 'python',
    [string]$Work = (Join-Path ([IO.Path]::GetTempPath()) 'kotobloom-theater-rhine'),
    [string]$Output = (Join-Path $PSScriptRoot '../outputs/Kotobloom-Theater.apk')
)
$ErrorActionPreference = 'Stop'
$clang = Join-Path $Ndk 'toolchains/llvm/prebuilt/windows-x86_64/bin/clang++.exe'
$renderer = Join-Path $Work 'librecord.so'
$shell = Join-Path $Work 'shell.apk'
New-Item -ItemType Directory -Path $Work,(Split-Path -Parent ([IO.Path]::GetFullPath($Output))) -Force | Out-Null
& $clang --target=aarch64-linux-android28 -std=c++17 -O3 -fvisibility=hidden -fPIC -shared -static-libstdc++ '-Wl,-z,max-page-size=16384' '-Wl,--gc-sections' '-Wl,--no-undefined' -s (Join-Path $PSScriptRoot 'native/record/record.cpp') -o $renderer -landroid -llog -lGLESv3
if ($LASTEXITCODE) { throw 'Record GLES build failed' }
& (Join-Path $PSScriptRoot 'build.ps1') -Sdk $Sdk -MusicPreview -EmbeddedRhine -Work (Join-Path $Work 'shell') -Output $shell -SigningDirectory $SigningDirectory
if ($LASTEXITCODE) { throw 'Android host build failed' }
$flutterArgs = @('--flutter-library', (Resolve-Path -LiteralPath $FlutterLibrary).Path)
if ($PersonalWallpapers) {
    $flutterArgs += @('--personal-wallpapers', (Resolve-Path -LiteralPath $PersonalWallpapers).Path)
}
if ($MediaExamples) {
    $flutterArgs += @('--media-examples', (Resolve-Path -LiteralPath $MediaExamples).Path)
}
& $Python (Join-Path $PSScriptRoot 'scripts/package_rhine_preview.py') --theater-base $Base --record-library $renderer --artifact $Artifact --apktool $Apktool --sdk $Sdk --shell $shell --work $Work --signing $SigningDirectory --output $Output @flutterArgs
if ($LASTEXITCODE) { throw 'Theater and Rhine packaging failed' }
Write-Output "APK: $Output"
