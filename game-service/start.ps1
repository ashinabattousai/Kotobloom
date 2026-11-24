param(
  [Parameter(Mandatory)]
  [uri]$Origin,
  [switch]$Steam
)

$ErrorActionPreference = 'Stop'
if (!$Origin.IsAbsoluteUri -or $Origin.Scheme -ne 'https' -or !$Origin.Host -or
    $Origin.UserInfo -or $Origin.AbsolutePath -ne '/' -or $Origin.Query -or $Origin.Fragment) {
  throw 'Use the HTTPS origin only, for example https://computer.example.ts.net'
}

$python = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
if (!(Test-Path -LiteralPath $python -PathType Leaf)) {
  throw 'The game-service Python environment is missing. See game-service/README.md.'
}

$token = Read-Host 'App pairing key (32 to 128 letters, digits, underscores or hyphens)' -MaskInput
if ($token -cnotmatch '\A[A-Za-z0-9_-]{32,128}\z') {
  throw 'The pairing key must contain 32 to 128 letters, digits, underscores or hyphens.'
}
$steamKey = if ($Steam) { (Read-Host 'Steam Web API Key' -MaskInput).Trim() }
if ($Steam -and !$steamKey) { throw 'Enter the Steam Web API Key from the Steam registration page.' }

Push-Location -LiteralPath $PSScriptRoot
try {
  $oldOrigin = $env:KOTO_GAME_ORIGIN
  $oldToken = $env:KOTO_GAME_TOKEN
  $oldSteamKey = $env:STEAM_WEB_API_KEY
  $env:KOTO_GAME_ORIGIN = $Origin.GetLeftPart([UriPartial]::Authority)
  $env:KOTO_GAME_TOKEN = $token
  $env:STEAM_WEB_API_KEY = $steamKey
  & $python -B -m uvicorn server:app --host 127.0.0.1 --port 8765 --workers 1 --no-access-log
  if ($LASTEXITCODE -ne 0) { throw "The game service exited with code $LASTEXITCODE." }
} finally {
  $env:KOTO_GAME_ORIGIN = $oldOrigin
  $env:KOTO_GAME_TOKEN = $oldToken
  $env:STEAM_WEB_API_KEY = $oldSteamKey
  Pop-Location
}
