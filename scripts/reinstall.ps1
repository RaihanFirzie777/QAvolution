# Instal ulang dependensi QAvolution sesuai package.json + verifikasi. Log: reinstall.log
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'reinstall.log'
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:Path"
$env:CI = '1'
Set-Location (Join-Path $root 'QAvolution')
"=== reinstall $(Get-Date) ===" | Out-File $log
if (Test-Path package-lock.json) { Remove-Item package-lock.json }
"--- npm install ---" | Out-File $log -Append
npm install --no-audit --no-fund *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"--- expo-doctor ---" | Out-File $log -Append
npx expo-doctor *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"--- tsc ---" | Out-File $log -Append
npx tsc --noEmit *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"=== DONE ===" | Out-File $log -Append
