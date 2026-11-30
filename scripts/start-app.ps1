# Menjalankan server Expo untuk QAvolution. Log: expo.log
$root = Split-Path $PSScriptRoot -Parent
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:Path"
Set-Location (Join-Path $root 'QAvolution')
npx expo start *> (Join-Path $root 'expo.log')
