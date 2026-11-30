# Unduh build Android EAS terbaru dan pasang ke HP yang tersambung via USB.
# Prasyarat: USB debugging aktif, sudah login, dan sudah ada build (eas-build-apk.ps1).
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:LOCALAPPDATA\Android\Sdk\platform-tools;$env:Path"
Set-Location (Join-Path $root 'QAvolution')

adb devices
npx.cmd --yes eas-cli@latest build:run --platform android --latest
