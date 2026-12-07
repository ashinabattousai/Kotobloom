param(
  [Parameter(Mandatory)][string]$Apk,
  [Parameter(Mandatory)][string]$Output,
  [Parameter(Mandatory)][string]$NotesFile,
  [string]$Sdk=$env:ANDROID_HOME
)
$ErrorActionPreference='Stop'
if(!$Sdk){throw 'Set ANDROID_HOME or pass -Sdk.'}
$apkFile=Get-Item -LiteralPath $Apk
if($apkFile.Length -lt 1 -or $apkFile.Length -gt 150MB){throw 'Invalid APK size.'}
$suffix=if($env:OS -eq 'Windows_NT'){'.exe'}else{''}
$tools=Join-Path $Sdk 'build-tools/35.0.0'
$certs=& java -jar (Join-Path $tools 'lib/apksigner.jar') verify --print-certs $apkFile.FullName
if($LASTEXITCODE){throw 'APK signature verification failed.'}
$expected='14259d324b61e7ce08d8eba10f2e6d8c3b70556815e949bd3399a5f1c0e27738'
$digests=@($certs | Select-String '^Signer #[0-9]+ certificate SHA-256 digest:\s+([a-f0-9]{64})$')
if($digests.Count -ne 1 -or $digests[0].Matches[0].Groups[1].Value -ne $expected){
  throw 'Use the production Kotobloom signing certificate.'
}
$badging=& (Join-Path $tools "aapt2$suffix") dump badging $apkFile.FullName
if($LASTEXITCODE){throw 'Could not read APK package information.'}
$package=$badging | Select-String "^package: name='com[.]kotobloom[.]app' versionCode='([0-9]+)' versionName='([0-9]{1,6}(?:[.][0-9]{1,6}){1,3})'" | Select-Object -First 1
if(!$package){throw 'Incorrect application ID or version.'}
$versionCode=[long]$package.Matches[0].Groups[1].Value
$versionName=$package.Matches[0].Groups[2].Value
if($versionCode -lt 1 -or $versionCode -gt 2100000000){throw 'Invalid Android versionCode.'}
if($apkFile.Name -cne "Kotobloom-v$versionName-$versionCode.apk"){
  throw "Name the APK Kotobloom-v$versionName-$versionCode.apk."
}
$notes=(Get-Content -LiteralPath $NotesFile -Raw -Encoding utf8).Trim()
if($notes.Length -gt 4000){throw 'Release notes exceed 4000 characters.'}
$metadata=[ordered]@{schema=1;packageName='com.kotobloom.app';versionCode=$versionCode;versionName=$versionName
  size=$apkFile.Length;sha256=(Get-FileHash -LiteralPath $apkFile.FullName).Hash.ToLowerInvariant();notes=$notes}
$path=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
$json=ConvertTo-Json -InputObject $metadata
if(Test-Path -LiteralPath $path){
  if([IO.File]::ReadAllText($path) -cne $json){throw 'Existing update.json belongs to different release data. Use a separate release folder.'}
}else{
  [IO.File]::WriteAllText($path,$json,[Text.UTF8Encoding]::new($false))
}
"Update manifest: $path"
