# Pasang Android Platform-Tools (adb) di folder user + cek device. Log: adb.log
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'adb.log'
"=== adb-setup $(Get-Date) ===" | Out-File $log
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$pt = "$sdk\platform-tools"
if (-not (Test-Path "$pt\adb.exe")) {
  "Mengunduh platform-tools..." | Out-File $log -Append
  $ProgressPreference = 'SilentlyContinue'
  New-Item -ItemType Directory -Force $sdk | Out-Null
  try {
    Invoke-WebRequest 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' -OutFile "$sdk\pt.zip" -ErrorAction Stop
    Expand-Archive "$sdk\pt.zip" $sdk -Force
    Remove-Item "$sdk\pt.zip"
  } catch { "ERROR download: $_" | Out-File $log -Append }
}
# ANDROID_HOME + PATH (permanen, level user)
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $sdk, 'User')
$u = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($u -notlike "*$pt*") { [Environment]::SetEnvironmentVariable('Path', "$u;$pt", 'User') }
$env:Path = "$pt;$env:Path"

& "$pt\adb.exe" version *>> $log
& "$pt\adb.exe" start-server *>> $log
Start-Sleep 3
"--- devices ---" | Out-File $log -Append
& "$pt\adb.exe" devices -l *>> $log
"--- model / android version ---" | Out-File $log -Append
& "$pt\adb.exe" shell getprop ro.product.model *>> $log
& "$pt\adb.exe" shell getprop ro.build.version.release *>> $log
"--- Expo Go terpasang? ---" | Out-File $log -Append
& "$pt\adb.exe" shell pm list packages host.exp.exponent *>> $log
"=== DONE ===" | Out-File $log -Append
