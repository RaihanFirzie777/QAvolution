$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'add-deps.log'
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:Path"
$env:CI = '1'
Set-Location (Join-Path $root 'QAvolution')
"=== add-deps $(Get-Date) ===" | Out-File $log
npx expo install expo-asset expo-font *>> $log
"EXIT $LASTEXITCODE" | Out-File $log -Append
"=== DONE ===" | Out-File $log -Append
