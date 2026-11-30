$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'expogo.log'
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
"=== $(Get-Date) ===" | Out-File $log
& $adb devices *>> $log
& $adb shell dumpsys package host.exp.exponent *>&1 | Select-String 'versionName|versionCode' | Out-File $log -Append
"=== DONE ===" | Out-File $log -Append
