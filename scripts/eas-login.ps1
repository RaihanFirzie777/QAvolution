# Login ke akun Expo (sekali). Interaktif: jalankan di terminal yang terlihat.
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:Path"
Set-Location (Join-Path $root 'QAvolution')

npx.cmd --yes eas-cli@latest login
npx.cmd --yes eas-cli@latest whoami
