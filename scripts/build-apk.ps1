# Build APK release QAvolution secara lokal. Pemakaian: build-apk.ps1 [-Install] [-Clean]
# Hasil: dist\QAvolution.apk. Log: build-apk.log
param([switch]$Install, [switch]$Clean, [switch]$NoBump)
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'build-apk.log'
$glog = Join-Path $root 'build-apk-gradle.log'
Set-Content $glog '' -Encoding UTF8
Start-Transcript -Path $log -Force | Out-Null

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$jdk = Get-ChildItem "$env:USERPROFILE\jdk" -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $jdk) { Write-Host 'JDK belum ada. Jalankan setup-android-build.ps1 dulu.'; Stop-Transcript | Out-Null; exit 1 }
$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = $sdk
$env:Path = "$env:USERPROFILE\nodejs\node-v22.23.4-win-x64;$($jdk.FullName)\bin;$sdk\platform-tools;$env:Path"

$app = Join-Path $root 'QAvolution'
Set-Location $app
$code = 0
try {
  # Naikkan versionCode (angka di kurung pada Firebase) kecuali -NoBump.
  if (-not $NoBump) { & (Join-Path $PSScriptRoot 'bump-version-code.ps1') }

  Write-Host '1) expo prebuild...' -ForegroundColor Cyan
  $pre = @('expo', 'prebuild', '--platform', 'android', '--no-install')
  if ($Clean) { $pre += '--clean' }
  & npx.cmd @pre 2>&1 | Tee-Object -FilePath $glog -Append
  if ($LASTEXITCODE -ne 0) { throw "prebuild gagal ($LASTEXITCODE)" }

  $lp = Join-Path $app 'android\local.properties'
  if (-not (Test-Path $lp)) { "sdk.dir=$($sdk -replace '\\','\\')" | Set-Content $lp -Encoding ASCII }

  Write-Host '2) gradle assembleRelease (pertama kali bisa 20-40+ menit)...' -ForegroundColor Cyan
  Push-Location (Join-Path $app 'android')
  & .\gradlew.bat assembleRelease --console=plain 2>&1 | Tee-Object -FilePath $glog -Append
  $g = $LASTEXITCODE
  Pop-Location
  if ($g -ne 0) { throw "gradle gagal ($g)" }

  $apk = Join-Path $app 'android\app\build\outputs\apk\release\app-release.apk'
  if (-not (Test-Path $apk)) { throw "APK tidak ditemukan: $apk" }
  $dist = Join-Path $root 'dist'
  New-Item -ItemType Directory -Force $dist | Out-Null
  Copy-Item $apk (Join-Path $dist 'QAvolution.apk') -Force
  Write-Host ("APK: {0} ({1:N1} MB)" -f (Join-Path $dist 'QAvolution.apk'), ((Get-Item (Join-Path $dist 'QAvolution.apk')).Length / 1MB)) -ForegroundColor Green

  if ($Install) {
    Write-Host '3) adb install...' -ForegroundColor Cyan
    adb devices
    adb install -r (Join-Path $dist 'QAvolution.apk')
    if ($LASTEXITCODE -ne 0) { throw "adb install gagal ($LASTEXITCODE)" }
  }
  Write-Host '=== DONE ==='
} catch {
  Write-Host "ERROR: $_" -ForegroundColor Red
  $code = 1
}
Stop-Transcript | Out-Null
exit $code
