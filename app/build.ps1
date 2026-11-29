param(
  [string]$Sdk = 'E:/android-sdk-ascii',
  [string]$Jdk = 'C:/Program Files/Microsoft/jdk-21.0.12.101-hotspot',
  [string]$Node = 'node',
  [string]$Work,
  [string]$Output,
  [string]$SigningDirectory,
  [switch]$NovelTest
)
$ErrorActionPreference = 'Stop'
[xml]$manifestInfo = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml') -Raw
$version = $manifestInfo.DocumentElement.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
$buildName = if ($NovelTest) { "kotobloom-$version-noveltest" } else { "kotobloom-$version" }
if (!$Work) { $Work = Join-Path $env:TEMP ($buildName + '/build') }
if (!$Output) {
  $apkName = if ($NovelTest) { "Kotobloom-$version-洛雪音源测试.apk" } else { "放課後テープ-$version.apk" }
  $Output = Join-Path $PSScriptRoot ('../outputs/' + $apkName)
}
if ($SigningDirectory) {
  $SigningDirectory = (Resolve-Path -LiteralPath $SigningDirectory).Path
  foreach ($file in @('kotobloom.p12', 'keystore-password.txt')) {
    if (!(Test-Path -LiteralPath (Join-Path $SigningDirectory $file) -PathType Leaf)) {
      throw "Missing signing input: $file"
    }
  }
}
& $Node (Join-Path $PSScriptRoot 'scripts/build_study_resources_preview.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Study resource preview generation failed' }
& $Node (Join-Path $PSScriptRoot 'scripts/build_word_knowledge_runtime.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Word knowledge generation failed' }
& $Node (Join-Path $PSScriptRoot 'scripts/build_lookup_order.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Lookup order generation failed' }
$bt = Join-Path $Sdk 'build-tools/35.0.0'
$androidJar = Join-Path $Sdk 'platforms/android-36/android.jar'
$xzJar = Join-Path $PSScriptRoot 'lib/xz-1.9.jar'
foreach ($required in @($androidJar,$xzJar,(Join-Path $bt 'aapt2.exe'),(Join-Path $Jdk 'bin/javac.exe'))) {
  if (-not (Test-Path -LiteralPath $required)) { throw "Missing build dependency: $required" }
}
function Run([string]$Exe,[string[]]$Arguments) {
  & $Exe @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE): $Exe" }
}
$Work = [IO.Path]::GetFullPath($Work)
New-Item -ItemType Directory -Force -Path $Work,(Join-Path $Work 'gen'),(Join-Path $Work 'classes'),(Join-Path $Work 'dex'),(Split-Path $Output) | Out-Null
Run (Join-Path $bt 'aapt2.exe') @('compile','--dir',(Join-Path $PSScriptRoot 'res'),'-o',(Join-Path $Work 'resources.zip'))
$manifest = Join-Path $PSScriptRoot 'AndroidManifest.xml'
$resourcePackage = @()
if ($NovelTest) {
  $testPackage = Join-Path $Work 'AndroidManifest.noveltest.xml'
  $xml = [IO.File]::ReadAllText($manifest).Replace('package="com.kotobloom.app"','package="com.kotobloom.app.noveltest"')
  $xml = $xml.Replace('android:name=".MainActivity"','android:name="com.kotobloom.app.MainActivity"')
  $xml = $xml.Replace('android:authorities="com.kotobloom.app.anki-media"','android:authorities="com.kotobloom.app.noveltest.anki-media"')
  $xml = $xml.Replace('android:label="@string/app_name"','android:label="放課後テープ · 洛雪音源测试"')
  $xml = $xml.Replace('<application ','<application android:debuggable="true" ')
  [IO.File]::WriteAllText($testPackage,$xml,[Text.UTF8Encoding]::new($false))
  $manifest = $testPackage
  $resourcePackage = @('--custom-package','com.kotobloom.app')
}
Run (Join-Path $bt 'aapt2.exe') (@('link','-0','ogg','-I',$androidJar,'--manifest',$manifest,'-A',(Join-Path $PSScriptRoot 'assets'),'--java',(Join-Path $Work 'gen'),'-o',(Join-Path $Work 'base.apk'),(Join-Path $Work 'resources.zip'))+$resourcePackage)
$sources = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src'),(Join-Path $Work 'gen') -Recurse -Filter '*.java' | ForEach-Object { '"' + $_.FullName.Replace('\','/') + '"' })
$sourceList = Join-Path $Work 'sources.txt'
[IO.File]::WriteAllLines($sourceList,$sources,[Text.UTF8Encoding]::new($false))
Run (Join-Path $Jdk 'bin/javac.exe') @('-encoding','UTF-8','-source','8','-target','8','-Xlint:-options','-bootclasspath',((Join-Path $bt 'core-lambda-stubs.jar')+';'+$androidJar),'-classpath',$xzJar,'-d',(Join-Path $Work 'classes'),('@'+$sourceList))
Run (Join-Path $Jdk 'bin/jar.exe') @('cf',(Join-Path $Work 'classes.jar'),'-C',(Join-Path $Work 'classes'),'.')
Run (Join-Path $Jdk 'bin/java.exe') @('-cp',(Join-Path $bt 'lib/d8.jar'),'com.android.tools.r8.D8','--release','--min-api','26','--lib',$androidJar,'--output',(Join-Path $Work 'dex'),(Join-Path $Work 'classes.jar'),$xzJar)
Run (Join-Path $Jdk 'bin/java.exe') @('-cp',$xzJar,(Join-Path $PSScriptRoot 'scripts/PackageApk.java'),(Join-Path $Work 'base.apk'),(Join-Path $Work 'dex/classes.dex'),(Join-Path $Work 'packaged.apk'))
Run (Join-Path $bt 'zipalign.exe') @('-f','-p','4',(Join-Path $Work 'packaged.apk'),(Join-Path $Work 'aligned.apk'))
$signing = if ($SigningDirectory) { $SigningDirectory } elseif ($NovelTest) { Join-Path $Work 'signing' } else { Join-Path $PSScriptRoot 'signing' }
New-Item -ItemType Directory -Force -Path $signing | Out-Null
$keyFile=Join-Path $signing 'kotobloom.p12'
$passFile=Join-Path $signing 'keystore-password.txt'
if(-not (Test-Path -LiteralPath $keyFile)) {
  if(-not (Test-Path -LiteralPath $passFile)) { [IO.File]::WriteAllText($passFile,[Guid]::NewGuid().ToString('N')) }
  Run (Join-Path $Jdk 'bin/keytool.exe') @('-genkeypair','-keystore',$keyFile,'-storetype','PKCS12','-storepass:file',$passFile,'-alias','kotobloom','-keyalg','RSA','-keysize','2048','-validity','10000','-dname','CN=Kotobloom Personal, O=Personal Learning, C=JP')
}
Run (Join-Path $Jdk 'bin/java.exe') @('-jar',(Join-Path $bt 'lib/apksigner.jar'),'sign','--ks',$keyFile,'--ks-pass',('file:'+$passFile),'--ks-key-alias','kotobloom','--v4-signing-enabled','false','--out',$Output,(Join-Path $Work 'aligned.apk'))
Run (Join-Path $Jdk 'bin/java.exe') @('-jar',(Join-Path $bt 'lib/apksigner.jar'),'verify','--verbose',$Output)
Write-Output "APK: $([IO.Path]::GetFullPath($Output))"
