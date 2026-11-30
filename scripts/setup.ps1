# Setup QAvolution: Node.js portable (tanpa admin) + dependensi proyek + MCP server BRIAM
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'setup.log'
"=== setup $(Get-Date) ===" | Out-File $log

$n = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64"
if (-not (Test-Path "$n\node.exe")) {
  "Node portable belum ada, mengunduh..." | Out-File $log -Append
  $ProgressPreference = 'SilentlyContinue'
  New-Item -ItemType Directory -Force "$env:USERPROFILE\nodejs" | Out-Null
  Invoke-WebRequest "https://nodejs.org/dist/v22.23.4/node-v22.23.4-win-x64.zip" -OutFile "$env:USERPROFILE\nodejs\node.zip"
  Expand-Archive "$env:USERPROFILE\nodejs\node.zip" "$env:USERPROFILE\nodejs" -Force
}

# Tambahkan ke PATH user (permanen) dan sesi ini
$u = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($u -notlike "*$n*") { [Environment]::SetEnvironmentVariable('Path', "$n;$u", 'User') }
$env:Path = "$n;$env:Path"

"NODE $(node -v) NPM $(npm -v)" | Out-File $log -Append

foreach ($dir in @('QAvolution', 'briam-mcp')) {
  $p = Join-Path $root $dir
  if (Test-Path "$p\package.json") {
    "--- npm install $dir ---" | Out-File $log -Append
    Push-Location $p
    npm install --no-audit --no-fund *>> $log
    "EXIT $LASTEXITCODE" | Out-File $log -Append
    Pop-Location
  }
}

Push-Location (Join-Path $root 'QAvolution')
"--- expo install --fix ---" | Out-File $log -Append
npx expo install --fix *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"--- tsc ---" | Out-File $log -Append
npx tsc --noEmit *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
Pop-Location

"=== DONE ===" | Out-File $log -Append
