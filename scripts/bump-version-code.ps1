# Menaikkan android.versionCode di QAvolution\app.json sebanyak 1 (angka di dalam kurung, mis. "1.0.0 (2)" di Firebase App Distribution).
# Bila belum ada, dibuat dengan nilai 2 (versionCode bawaan Android adalah 1). Tidak memformat ulang berkas lain.
# Dipanggil oleh build-apk.ps1 dan build-apk-clean.ps1 sebelum prebuild.
param([string]$AppJson = (Join-Path (Split-Path $PSScriptRoot -Parent) 'QAvolution\app.json'))
$ErrorActionPreference = 'Stop'
$text = [IO.File]::ReadAllText($AppJson)
$nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }

$m = [regex]::Match($text, '"versionCode"\s*:\s*(\d+)')
if ($m.Success) {
  $next = [int]$m.Groups[1].Value + 1
  $text = $text.Substring(0, $m.Index) + '"versionCode": ' + $next + $text.Substring($m.Index + $m.Length)
} else {
  $pkg = [regex]::Match($text, '("android"\s*:\s*\{\s*"package"\s*:\s*"[^"]+",)')
  if (-not $pkg.Success) { throw 'Blok "android" dengan "package" tidak ditemukan di app.json.' }
  $next = 2
  $text = $text.Insert($pkg.Index + $pkg.Length, $nl + '      "versionCode": ' + $next + ',')
}
[IO.File]::WriteAllText($AppJson, $text, (New-Object Text.UTF8Encoding($false)))
Write-Host "versionCode -> $next" -ForegroundColor Cyan
