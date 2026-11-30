# Build APK di cloud Expo (EAS Build), profil "preview" di QAvolution\eas.json.
# Prasyarat: sudah login (eas-login.ps1).
#
# Jalankan pertama kali akan bertanya:
#  - membuat/menautkan project EAS -> jawab Y. Ini menulis extra.eas.projectId dan owner ke app.json.
#  - membuat Android keystore baru -> jawab Y. Keystore disimpan oleh Expo.
# Build memakan waktu sekitar 10-20 menit (free tier bisa antre lebih lama).
# Di akhir, URL unduhan dan QR ditampilkan; build juga terlihat di https://expo.dev.
#
# Skrip ini interaktif: jalankan di terminal yang terlihat, jangan alihkan output (tanpa > atau Tee).
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$env:Path"
Set-Location (Join-Path $root 'QAvolution')

npx.cmd --yes eas-cli@latest build --platform android --profile preview
