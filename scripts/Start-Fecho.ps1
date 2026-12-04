[CmdletBinding()]
param([switch]$Check,[switch]$Rebuild,[switch]$Stop,[switch]$ServerOnly,[ValidateSet('start','new','stop','report')][string]$Training)
$ErrorActionPreference = 'Stop'
function Set-FechoProcessPath([string[]]$Paths) {
  # cmd.exe deixa de resolver executaveis quando PATH ultrapassa seu limite.
  # Mesclar o PATH de usuario sem duplicar entradas e preservar a precedencia.
  $seen = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
  $entries = foreach ($block in $Paths) {
    if (-not $block) { continue }
    foreach ($entry in $block.Split(';')) {
      $part = $entry.Trim().Trim('"')
      if (-not $part) { continue }
      $key = $part.Replace('/','\')
      if ($key.Length -gt 3) { $key = $key.TrimEnd('\') }
      if ($seen.Add($key)) { $part }
    }
  }
  $env:Path = $entries -join ';'
}
try {
  Set-FechoProcessPath @($env:Path, [Environment]::GetEnvironmentVariable('Path','User'))
  $env:FECHO_POWERSHELL_EXE = (Get-Process -Id $PID).Path
  $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCommand) { throw 'Node.js nao encontrado. Instale ou ative Node 22.22 ou superior.' }
  $nodePath = $nodeCommand.Source
  Set-FechoProcessPath @((Split-Path -Parent $nodePath), $env:Path)
  & $nodePath -e "const [major,minor]=process.versions.node.split('.').map(Number);if(major<22||(major===22&&minor<22))process.exit(1)"
  if ($LASTEXITCODE -ne 0) { throw 'Este projeto precisa de Node 22.22 ou superior.' }
  $pnpmCommand = Get-Command pnpm -ErrorAction SilentlyContinue
  if ($pnpmCommand) { $env:FECHO_PNPM_PATH = $pnpmCommand.Source }
  else {
    $packages = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
    $pnpmCandidate = Get-ChildItem -LiteralPath $packages -Directory -Filter 'pnpm.pnpm_*' -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'pnpm.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $pnpmCandidate) { throw 'pnpm nao encontrado. Instale pnpm 11.3.0.' }
    $env:FECHO_PNPM_PATH = $pnpmCandidate
  }
  Set-FechoProcessPath @((Split-Path -Parent $env:FECHO_PNPM_PATH), $env:Path)
  $dockerCommand = Get-Command docker -ErrorAction SilentlyContinue
  $env:FECHO_DOCKER_PATH = if ($dockerCommand) { $dockerCommand.Source } else { Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe' }
  if (-not (Test-Path -LiteralPath $env:FECHO_DOCKER_PATH)) { throw 'Docker Desktop nao encontrado.' }
  $launcherArguments = @()
  if ($Check) { $launcherArguments += '--check' }
  if ($Rebuild) { $launcherArguments += '--rebuild' }
  if ($Stop) { $launcherArguments += '--stop' }
  if ($ServerOnly) { $launcherArguments += '--server-only' }
  if ($Training) { & $nodePath (Join-Path $PSScriptRoot 'training-launcher.mjs') $Training }
  else { & $nodePath (Join-Path $PSScriptRoot 'fecho-launcher.mjs') @launcherArguments }
  exit $LASTEXITCODE
} catch { Write-Host ('Falha ao iniciar Fecho: ' + $_.Exception.Message) -ForegroundColor Red; exit 1 }
