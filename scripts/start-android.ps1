# Jalankan QAvolution di HP Android yang tersambung via USB.
# Pemakaian: powershell -ExecutionPolicy Bypass -File scripts\start-android.ps1
$root = Split-Path $PSScriptRoot -Parent
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_HOME = $sdk
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$sdk\platform-tools;$env:Path"

Set-Location (Join-Path $root 'QAvolution')

Write-Host '1) Memastikan dependensi lengkap...' -ForegroundColor Cyan
npm install --no-audit --no-fund
npx expo install --fix

Write-Host '2) Mengecek HP Android...' -ForegroundColor Cyan
adb devices
# Teruskan port Metro dari HP ke laptop lewat kabel USB (tidak perlu Wi-Fi yang sama)
adb reverse tcp:8081 tcp:8081

Write-Host '3) Menjalankan aplikasi di HP (Expo Go akan dipasang otomatis bila belum ada)...' -ForegroundColor Cyan
npx expo start --android --localhost --clear
