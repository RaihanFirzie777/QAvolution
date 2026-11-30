# Ganti ninja di CMake 3.22.1 (SDK) dengan ninja 1.12.1 (mendukung long path Windows). Idempotent. Log: fix-ninja.log
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
Start-Transcript -Path (Join-Path $root 'fix-ninja.log') -Force | Out-Null
try {
  $target = '1.12.1'
  $exe = "$env:LOCALAPPDATA\Android\Sdk\cmake\3.22.1\bin\ninja.exe"
  if (-not (Test-Path $exe)) { throw "ninja.exe tidak ada: $exe" }
  $old = (& $exe --version).Trim()
  Write-Host "ninja versi sekarang: $old"
  if ($old -eq $target) { Write-Host 'Sudah versi target, lewati.' }
  else {
    $bak = "$exe.bak-$old"
    if (-not (Test-Path $bak)) { Copy-Item $exe $bak }
    $zip = Join-Path $env:TEMP 'ninja-win.zip'
    $tmp = Join-Path $env:TEMP 'ninja-win-x'
    Invoke-WebRequest "https://github.com/ninja-build/ninja/releases/download/v$target/ninja-win.zip" -OutFile $zip -UseBasicParsing
    if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
    Expand-Archive $zip $tmp -Force
    Copy-Item (Join-Path $tmp 'ninja.exe') $exe -Force
    Remove-Item $zip, $tmp -Recurse -Force
    Write-Host "ninja versi baru: $((& $exe --version).Trim())"
  }
} catch { Write-Host "ERROR: $_" }
Stop-Transcript | Out-Null
