# Upgrade QAvolution ke Expo SDK 58 (sesuai Expo Go 58 di HP). Log: upgrade.log
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'upgrade.log'
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:Path"
$env:CI = '1'
Set-Location (Join-Path $root 'QAvolution')
"=== upgrade $(Get-Date) ===" | Out-File $log
"--- npm install expo@^58 ---" | Out-File $log -Append
npm install expo@^58.0.0 --no-audit --no-fund *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"--- expo install --fix ---" | Out-File $log -Append
npx expo install --fix *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"--- expo-doctor ---" | Out-File $log -Append
npx expo-doctor *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"--- tsc ---" | Out-File $log -Append
npx tsc --noEmit *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"=== DONE ===" | Out-File $log -Append
