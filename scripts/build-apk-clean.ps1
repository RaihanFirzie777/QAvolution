# Build APK release QAvolution dari nol. Menjalankan tepat tiga langkah ini:
#   cd QAvolution
#   npx expo prebuild --clean
#   cd android; .\gradlew.bat assembleRelease
# Pemakaian: build-apk-clean.ps1 [-Install]
# Hasil: dist\QAvolution.apk (salinan dari android\app\build\outputs\apk\release\app-release.apk). Log: build-apk-clean.log
# Catatan: `prebuild --clean` MENGHAPUS dan membuat ulang folder QAvolution\android. Perubahan manual di folder itu hilang.
param([switch]$Install, [switch]$NoBump)
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'build-apk-clean.log'
Start-Transcript -Path $log -Force | Out-Null

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$jdk = Get-ChildItem "$env:USERPROFILE\jdk" -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $jdk) { Write-Host 'JDK belum ada. Jalankan task "QAvolution: Setup build Android (sekali)" dulu.'; Stop-Transcript | Out-Null; exit 1 }
$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = $sdk
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$($jdk.FullName)\bin;$sdk\platform-tools;$env:Path"
# Mode non-interaktif agar prebuild tidak berhenti menunggu jawaban.
$env:CI = '1'

$app = Join-Path $root 'QAvolution'
$code = 0
try {
  Set-Location $app

  # Naikkan versionCode (angka di kurung pada Firebase) kecuali -NoBump.
  if (-not $NoBump) { & (Join-Path $PSScriptRoot 'bump-version-code.ps1') }

  Write-Host '1) npx expo prebuild --clean' -ForegroundColor Cyan
  & npx.cmd expo prebuild --clean
  if ($LASTEXITCODE -ne 0) { throw "prebuild gagal ($LASTEXITCODE)" }

  # prebuild --clean membuat ulang android\ tanpa local.properties; Gradle butuh lokasi SDK.
  $androidDir = Join-Path $app 'android'
  $lp = Join-Path $androidDir 'local.properties'
  if (-not (Test-Path $lp)) { "sdk.dir=$($sdk -replace '\\','\\')" | Set-Content $lp -Encoding ASCII }

  Write-Host '2) cd android; .\gradlew.bat assembleRelease (pertama kali bisa 20-40+ menit)' -ForegroundColor Cyan
  Set-Location $androidDir
  & .\gradlew.bat assembleRelease
  if ($LASTEXITCODE -ne 0) { throw "gradle gagal ($LASTEXITCODE)" }

  $apk = Join-Path $androidDir 'app\build\outputs\apk\release\app-release.apk'
  if (-not (Test-Path $apk)) { throw "APK tidak ditemukan: $apk" }
  $dist = Join-Path $root 'dist'
  New-Item -ItemType Directory -Force $dist | Out-Null
  $out = Join-Path $dist 'QAvolution.apk'
  Copy-Item $apk $out -Force
  Write-Host ("APK: {0} ({1:N1} MB)" -f $out, ((Get-Item $out).Length / 1MB)) -ForegroundColor Green

  if ($Install) {
    Write-Host '3) adb install...' -ForegroundColor Cyan
    adb devices
    adb install -r $out
    if ($LASTEXITCODE -ne 0) { throw "adb install gagal ($LASTEXITCODE)" }
  }
  Write-Host '=== DONE ==='
} catch {
  Write-Host "ERROR: $_" -ForegroundColor Red
  $code = 1
}
Stop-Transcript | Out-Null
exit $code
