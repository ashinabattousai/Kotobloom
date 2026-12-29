param(
  [string]$Sdk,
  [string]$Jdk = $env:JAVA_HOME,
  [string]$Node = 'node',
  [string]$Work,
  [string]$Output,
  [string]$SigningDirectory,
  [switch]$EmbeddedRhine,
  [switch]$NovelTest,
  [switch]$AccountTest,
  [switch]$TheaterPreview,
  [switch]$MusicPreview
)
$ErrorActionPreference = 'Stop'
if (([int]$NovelTest.IsPresent + [int]$AccountTest.IsPresent + [int]$MusicPreview.IsPresent + [int]$TheaterPreview.IsPresent) -gt 1) { throw 'Choose one test APK flavor.' }
if (!$Sdk) { $Sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT } }
if (!$Sdk) { throw 'Set ANDROID_HOME or pass -Sdk with the Android SDK path.' }
if (!$Jdk) { throw 'Set JAVA_HOME or pass -Jdk with the JDK path.' }
$Sdk = (Resolve-Path -LiteralPath $Sdk).Path
$Jdk = (Resolve-Path -LiteralPath $Jdk).Path
$exeSuffix = if ($env:OS -eq 'Windows_NT') { '.exe' } else { '' }
$pathSeparator = [IO.Path]::PathSeparator
$bt = Join-Path $Sdk 'build-tools/35.0.0'
$androidJar = Join-Path $Sdk 'platforms/android-36/android.jar'
if (!(Test-Path -LiteralPath $androidJar)) { $androidJar = Join-Path $Sdk 'platforms/android-36.1/android.jar' }
$xzJar = Join-Path $PSScriptRoot 'lib/xz-1.9.jar'
$aapt2 = Join-Path $bt "aapt2$exeSuffix"
$zipalign = Join-Path $bt "zipalign$exeSuffix"
$java = Join-Path $Jdk "bin/java$exeSuffix"
$javac = Join-Path $Jdk "bin/javac$exeSuffix"
$jar = Join-Path $Jdk "bin/jar$exeSuffix"
$keytool = Join-Path $Jdk "bin/keytool$exeSuffix"
$lambdaJar = Join-Path $bt 'core-lambda-stubs.jar'
$d8Jar = Join-Path $bt 'lib/d8.jar'
$signerJar = Join-Path $bt 'lib/apksigner.jar'
foreach ($required in @($androidJar,$xzJar,$aapt2,$zipalign,$java,$javac,$jar,$keytool,$lambdaJar,$d8Jar,$signerJar)) {
  if (!(Test-Path -LiteralPath $required -PathType Leaf)) { throw "Missing build dependency: $required" }
}
[xml]$manifestInfo = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml') -Raw
$application = $manifestInfo.DocumentElement.SelectSingleNode('application')
if ($application.GetAttribute('debuggable','http://schemas.android.com/apk/res/android') -eq 'true') {
  throw 'The source manifest must disable debugging for normal builds.'
}
$version = $manifestInfo.DocumentElement.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
$testSuffix = if ($TheaterPreview) { 'theaterpreview' } elseif ($MusicPreview) { 'rhinepreview' } elseif ($AccountTest) { 'accounttest' } elseif ($NovelTest) { 'noveltest' } else { '' }
$testLabel = if ($TheaterPreview) { '放映室预览' } elseif ($MusicPreview) { '影音预览' } elseif ($AccountTest) { '账号本地测试' } else { '洛雪音源测试' }
$buildName = if ($testSuffix) { "kotobloom-$version-$testSuffix" } else { "kotobloom-$version" }
if (!$Work) { $Work = Join-Path ([IO.Path]::GetTempPath()) ($buildName + '/build') }
if (!$Output) {
  $apkName = if ($testSuffix) { "Kotobloom-$version-$testLabel.apk" } else { "放課後テープ-$version.apk" }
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
& $Node (Join-Path $PSScriptRoot 'scripts/build_license_manifest.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Data source licensing manifest generation failed' }
function Run([string]$Exe,[string[]]$Arguments) {
  & $Exe @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE): $Exe" }
}
$Work = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Work)
$Output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
New-Item -ItemType Directory -Force -Path $Work,(Join-Path $Work 'gen'),(Join-Path $Work 'classes'),(Join-Path $Work 'dex'),(Split-Path $Output) | Out-Null
Run $aapt2 @('compile','--dir',(Join-Path $PSScriptRoot 'res'),'-o',(Join-Path $Work 'resources.zip'))
$manifest = Join-Path $PSScriptRoot 'AndroidManifest.xml'
$resourcePackage = @()
if ($testSuffix) {
  Write-Warning "Building a separate local test APK ($testSuffix)."
  $testPackage = Join-Path $Work "AndroidManifest.$testSuffix.xml"
  $xml = [IO.File]::ReadAllText($manifest).Replace('package="com.kotobloom.app"',"package=`"com.kotobloom.app.$testSuffix`"")
  $xml = $xml.Replace('android:name=".MainActivity"','android:name="com.kotobloom.app.MainActivity"')
  $xml = $xml.Replace('android:authorities="com.kotobloom.app.anki-media"',"android:authorities=`"com.kotobloom.app.$testSuffix.anki-media`"")
  $xml = $xml.Replace('android:authorities="com.kotobloom.app.updates"',"android:authorities=`"com.kotobloom.app.$testSuffix.updates`"")
  $xml = $xml.Replace('android:label="@string/app_name"',"android:label=`"放課後テープ · $testLabel`"")
  if ($MusicPreview) {
    # Allow an in-place update from the earlier isolated Rhine reference build.
    $xml = $xml -replace 'android:versionCode="[0-9]+"','android:versionCode="799826"'
  } elseif (!$TheaterPreview) {
    $xml = $xml.Replace('<application ','<application android:debuggable="true" ')
  }
  [IO.File]::WriteAllText($testPackage,$xml,[Text.UTF8Encoding]::new($false))
  $manifest = $testPackage
  $resourcePackage = @('--custom-package','com.kotobloom.app')
}
Run $aapt2 (@('link','-0','ogg','-0','wav','-I',$androidJar,'--manifest',$manifest,'-A',(Join-Path $PSScriptRoot 'assets'),'--java',(Join-Path $Work 'gen'),'-o',(Join-Path $Work 'base.apk'),(Join-Path $Work 'resources.zip'))+$resourcePackage)
$sourceRoots = @((Join-Path $PSScriptRoot 'src'), (Join-Path $Work 'gen'))
$sources = @(Get-ChildItem -LiteralPath $sourceRoots -Recurse -Filter '*.java')
if ($EmbeddedRhine) {
  if (!$MusicPreview) { throw 'The embedded Rhine host requires the MusicPreview build.' }
  $sources = @($sources | Where-Object Name -ne 'PageActivity.java')
  $sources += @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src-rhine') -Recurse -Filter '*.java')
}
$sources = @($sources | ForEach-Object { '"' + $_.FullName.Replace('\','/') + '"' })
$sourceList = Join-Path $Work 'sources.txt'
[IO.File]::WriteAllLines($sourceList,$sources,[Text.UTF8Encoding]::new($false))
Run $javac @('-encoding','UTF-8','-source','8','-target','8','-Xlint:-options','-bootclasspath',($lambdaJar+$pathSeparator+$androidJar),'-classpath',$xzJar,'-d',(Join-Path $Work 'classes'),('@'+$sourceList))
Run $jar @('cf',(Join-Path $Work 'classes.jar'),'-C',(Join-Path $Work 'classes'),'.')
Run $java @('-cp',$d8Jar,'com.android.tools.r8.D8','--release','--min-api','26','--lib',$androidJar,'--output',(Join-Path $Work 'dex'),(Join-Path $Work 'classes.jar'),$xzJar)
Run $java @('-cp',$xzJar,(Join-Path $PSScriptRoot 'scripts/PackageApk.java'),(Join-Path $Work 'base.apk'),(Join-Path $Work 'dex/classes.dex'),(Join-Path $Work 'packaged.apk'))
Run $zipalign @('-f','-p','4',(Join-Path $Work 'packaged.apk'),(Join-Path $Work 'aligned.apk'))
$signing = if ($SigningDirectory) { $SigningDirectory } elseif ($testSuffix) { Join-Path $Work 'signing' } else { Join-Path $PSScriptRoot 'signing' }
New-Item -ItemType Directory -Force -Path $signing | Out-Null
$keyFile=Join-Path $signing 'kotobloom.p12'
$passFile=Join-Path $signing 'keystore-password.txt'
if(-not (Test-Path -LiteralPath $keyFile)) {
  if(-not (Test-Path -LiteralPath $passFile)) { [IO.File]::WriteAllText($passFile,[Guid]::NewGuid().ToString('N')) }
  Run $keytool @('-genkeypair','-keystore',$keyFile,'-storetype','PKCS12','-storepass:file',$passFile,'-alias','kotobloom','-keyalg','RSA','-keysize','2048','-validity','10000','-dname','CN=Kotobloom Personal, O=Personal Learning, C=JP')
}
Run $java @('-jar',$signerJar,'sign','--ks',$keyFile,'--ks-pass',('file:'+$passFile),'--ks-key-alias','kotobloom','--v4-signing-enabled','false','--out',$Output,(Join-Path $Work 'aligned.apk'))
Run $java @('-jar',$signerJar,'verify','--verbose',$Output)
Write-Output "APK: $([IO.Path]::GetFullPath($Output))"
