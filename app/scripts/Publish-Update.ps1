[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Apk,
  [Parameter(Mandatory)][string]$NotesFile,
  [string]$Sdk=$env:ANDROID_HOME,
  [switch]$Publish
)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$false
$repo='ashinabattousai/Kotobloom-downloads'
$apkFile=Get-Item -LiteralPath $Apk
$notesPath=(Get-Item -LiteralPath $NotesFile).FullName
$manifestPath=Join-Path $apkFile.DirectoryName 'update.json'
& (Join-Path $PSScriptRoot 'New-UpdateManifest.ps1') -Apk $apkFile.FullName -Output $manifestPath -NotesFile $notesPath -Sdk $Sdk
$manifest=Get-Content -LiteralPath $manifestPath -Raw -Encoding utf8 | ConvertFrom-Json
if(!$Publish){return}

function Invoke-GitHub([string[]]$Arguments) {
  $output=& gh @Arguments
  if($LASTEXITCODE -ne 0){throw "GitHub command failed: $($Arguments -join ' ')"}
  return $output
}

$tag="v$($manifest.versionName)"
$releaseRoot="https://github.com/$repo/releases"
$latestUrl="$releaseRoot/latest/download/update.json"
function Get-PublicManifest {
  $requestId=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $response=Invoke-WebRequest -Uri ("${latestUrl}?check=$requestId") -TimeoutSec 20 -Headers @{'Cache-Control'='no-cache'}
  $text=if($response.Content -is [byte[]]){[Text.Encoding]::UTF8.GetString($response.Content)}else{[string]$response.Content}
  return $text | ConvertFrom-Json
}
function Assert-VersionOrder {
  $current=Get-PublicManifest
  if($current.schema -ne 1 -or $current.packageName -ne $manifest.packageName){
    throw 'The public update manifest could not be validated.'
  }
  if($current.versionCode -gt $manifest.versionCode -or
    ($current.versionCode -eq $manifest.versionCode -and $current.sha256 -cne $manifest.sha256)){
    throw 'Use a higher Android versionCode for a new update.'
  }
}
Assert-VersionOrder

$releases=Invoke-GitHub @('release','list','--repo',$repo,'--limit','100','--json','tagName,isDraft') | ConvertFrom-Json
$release=$releases | Where-Object tagName -CEQ $tag | Select-Object -First 1
if(!$release){
  Invoke-GitHub @('release','create',$tag,'--repo',$repo,'--draft','--title',"Kotobloom $tag",'--notes-file',$notesPath) | Out-Null
}
$info=Invoke-GitHub @('release','view',$tag,'--repo',$repo,'--json','databaseId,isDraft,isPrerelease') | ConvertFrom-Json
if($info.isPrerelease){throw "$tag is already a prerelease."}
$assets=Invoke-GitHub @('api',"repos/$repo/releases/$($info.databaseId)/assets") | ConvertFrom-Json
$files=@($apkFile,(Get-Item -LiteralPath $manifestPath))
foreach($file in $files){
  $existing=$assets | Where-Object name -CEQ $file.Name | Select-Object -First 1
  if(!$existing){
    if(!$info.isDraft){throw "The published release is missing $($file.Name)."}
    Invoke-GitHub @('release','upload',$tag,$file.FullName,'--repo',$repo)
  }
}
$assets=Invoke-GitHub @('api',"repos/$repo/releases/$($info.databaseId)/assets") | ConvertFrom-Json
foreach($file in $files){
  $asset=$assets | Where-Object name -CEQ $file.Name | Select-Object -First 1
  $digest=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  if(!$asset -or $asset.state -ne 'uploaded' -or $asset.size -ne $file.Length -or $asset.digest -cne "sha256:$digest"){
    throw "GitHub asset verification failed for $($file.Name)."
  }
}

Assert-VersionOrder
$latest=Invoke-GitHub @('api',"repos/$repo/releases/latest",'--jq','.tag_name')
if($info.isDraft -or $latest -cne $tag){
  Invoke-GitHub @('release','edit',$tag,'--repo',$repo,'--draft=false','--latest') | Out-Null
}
for($attempt=0;$attempt -lt 6;$attempt++){
  try {
    $public=Get-PublicManifest
    if($public.schema -eq $manifest.schema -and $public.packageName -ceq $manifest.packageName -and
      $public.versionCode -eq $manifest.versionCode -and $public.versionName -ceq $manifest.versionName -and
      $public.size -eq $manifest.size -and $public.sha256 -ceq $manifest.sha256 -and $public.notes -ceq $manifest.notes){
      Write-Output "Verified public update: $releaseRoot/tag/$tag"
      return
    }
  }catch{
    if($attempt -eq 5){throw}
  }
  if($attempt -lt 5){Start-Sleep -Seconds 3}
}
throw 'The release was published, but the public update manifest did not confirm the expected version.'
