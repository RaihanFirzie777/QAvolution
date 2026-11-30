# Setup sekali: JDK 17 portable + Android cmdline-tools + SDK packages untuk build APK (tanpa admin, tanpa Android Studio).
# Idempotent. Log: setup-android-build.log
# Versi (dari react-native 0.88.1 libs.versions.toml): compileSdk 37, buildTools 37.0.0, NDK 27.1.12297006, AGP 9.2.1 (butuh JDK 17+).
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'setup-android-build.log'
Start-Transcript -Path $log -Force | Out-Null
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$JdkMajor = 17
$Platform = 'platforms/android-37.0'
$BuildTools = 'build-tools/37.0.0'
$Ndk = 'ndk/27.1.12297006'

# --- JDK ---
$jdkRoot = Join-Path $env:USERPROFILE 'jdk'
$jdkHome = Get-ChildItem $jdkRoot -Directory -Filter "jdk-$JdkMajor*" -ErrorAction SilentlyContinue | Where-Object { Test-Path "$($_.FullName)\bin\java.exe" } | Select-Object -First 1
if (-not $jdkHome) {
  Write-Host "Mengunduh JDK $JdkMajor (Temurin)..."
  New-Item -ItemType Directory -Force $jdkRoot | Out-Null
  $zip = Join-Path $jdkRoot 'jdk.zip'
  Invoke-WebRequest "https://api.adoptium.net/v3/binary/latest/$JdkMajor/ga/windows/x64/jdk/hotspot/normal/eclipse" -OutFile $zip -UseBasicParsing
  Expand-Archive $zip $jdkRoot -Force
  Remove-Item $zip
  $jdkHome = Get-ChildItem $jdkRoot -Directory -Filter "jdk-$JdkMajor*" | Where-Object { Test-Path "$($_.FullName)\bin\java.exe" } | Select-Object -First 1
}
$JAVA_HOME = $jdkHome.FullName
Write-Host "JAVA_HOME = $JAVA_HOME"
[Environment]::SetEnvironmentVariable('JAVA_HOME', $JAVA_HOME, 'User')
$u = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($u -notlike "*$JAVA_HOME\bin*") { [Environment]::SetEnvironmentVariable('Path', "$JAVA_HOME\bin;$u", 'User') }
$env:JAVA_HOME = $JAVA_HOME
$env:Path = "$JAVA_HOME\bin;$env:Path"
& "$JAVA_HOME\bin\java.exe" -version 2>&1 | Write-Host

# --- cmdline-tools ---
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$sdkmanager = "$sdk\cmdline-tools\latest\bin\sdkmanager.bat"
if (-not (Test-Path $sdkmanager)) {
  Write-Host 'Mencari versi cmdline-tools terbaru...'
  [xml]$repo = (Invoke-WebRequest 'https://dl.google.com/android/repository/repository2-3.xml' -UseBasicParsing).Content
  $pkg = $repo.'sdk-repository'.remotePackage | Where-Object { $_.path -eq 'cmdline-tools;latest' } | Select-Object -First 1
  $arch = $pkg.archives.archive | Where-Object { $_.'host-os' -eq 'windows' } | Select-Object -First 1
  $file = $arch.complete.url
  if (-not $file) { throw 'URL cmdline-tools tidak ditemukan di repository2-3.xml' }
  Write-Host "Mengunduh $file"
  New-Item -ItemType Directory -Force $sdk | Out-Null
  $zip = "$sdk\cmdline-tools.zip"
  Invoke-WebRequest "https://dl.google.com/android/repository/$file" -OutFile $zip -UseBasicParsing
  $tmp = "$sdk\cmdline-tools-tmp"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive $zip $tmp -Force
  New-Item -ItemType Directory -Force "$sdk\cmdline-tools" | Out-Null
  if (Test-Path "$sdk\cmdline-tools\latest") { Remove-Item "$sdk\cmdline-tools\latest" -Recurse -Force }
  Move-Item "$tmp\cmdline-tools" "$sdk\cmdline-tools\latest"
  Remove-Item $tmp -Recurse -Force
  Remove-Item $zip
}
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $sdk, 'User')
$env:ANDROID_HOME = $sdk

# --- paket SDK ---
# sdkmanager sekarang deprecated & meneruskan ke Android CLI (android.exe); path paket pakai slash (';' dirusak cmd.exe).
# Opsi --licenses tidak dipakai lagi; lisensi ditangani di bawah.
$android = "$sdk\cmdline-tools\latest\bin\android.exe"
Write-Host 'Memasang paket SDK (android sdk install)...'
& $android --no-metrics --sdk="$sdk" sdk install $Platform $BuildTools $Ndk 2>&1 | Write-Host
& $android --no-metrics --sdk="$sdk" sdk list 2>&1 | Write-Host
Write-Host "Licenses dir: $(Test-Path "$sdk\licenses") -> $(if (Test-Path "$sdk\licenses") { (Get-ChildItem "$sdk\licenses").Name -join ', ' })"
if (Test-Path "$env:LOCALAPPDATA\Android\Sdk\cmake\3.22.1\bin\ninja.exe") { & "$PSScriptRoot\fix-ninja.ps1" }
Write-Host '=== DONE ==='
Stop-Transcript | Out-Null
