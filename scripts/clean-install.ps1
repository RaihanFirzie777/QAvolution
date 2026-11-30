# Instal bersih dependensi QAvolution (hapus node_modules + lockfile), lalu verifikasi.
# Dipakai saat node_modules tercampur versi lama (mis. 2 versi metro). Log: clean-install.log
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'clean-install.log'
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:Path"
$env:CI = '1'
Set-Location (Join-Path $root 'QAvolution')
"=== clean-install $(Get-Date) ===" | Tee-Object $log

Write-Host 'Menghapus node_modules, package-lock.json, dan cache .expo ...' -ForegroundColor Cyan
foreach ($p in 'node_modules', 'package-lock.json', '.expo') {
  if (Test-Path $p) { Remove-Item $p -Recurse -Force }
}

Write-Host 'npm install ...' -ForegroundColor Cyan
npm install --no-audit --no-fund *>&1 | Tee-Object $log -Append
"npm EXIT $LASTEXITCODE" | Tee-Object $log -Append

Write-Host 'expo-doctor ...' -ForegroundColor Cyan
npx expo-doctor *>&1 | Tee-Object $log -Append
"doctor EXIT $LASTEXITCODE" | Tee-Object $log -Append

Write-Host 'type-check ...' -ForegroundColor Cyan
npx tsc --noEmit *>&1 | Tee-Object $log -Append
"tsc EXIT $LASTEXITCODE" | Tee-Object $log -Append
"=== DONE ===" | Tee-Object $log -Append
