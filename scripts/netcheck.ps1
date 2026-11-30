$log = Join-Path (Split-Path $PSScriptRoot -Parent) 'netcheck.log'
"=== netcheck $(Get-Date) ===" | Out-File $log
$ProgressPreference = 'SilentlyContinue'
foreach ($u in 'https://registry.npmjs.org/expo', 'https://am.bri.co.id/openam/json/serverinfo/*') {
  try {
    $r = Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 20 -Method Get
    "$u -> HTTP $($r.StatusCode) ($($r.RawContentLength) bytes)" | Out-File $log -Append
  } catch { "$u -> ERROR $($_.Exception.Message)" | Out-File $log -Append }
}
"--- WinHTTP proxy ---" | Out-File $log -Append
netsh winhttp show proxy | Out-File $log -Append
"--- IE/User proxy ---" | Out-File $log -Append
Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' | Select-Object ProxyEnable, ProxyServer, AutoConfigURL | Format-List | Out-File $log -Append
"--- env proxy ---" | Out-File $log -Append
"HTTP_PROXY=$env:HTTP_PROXY HTTPS_PROXY=$env:HTTPS_PROXY" | Out-File $log -Append
"--- npm processes ---" | Out-File $log -Append
Get-Process node -ErrorAction SilentlyContinue | Select-Object Id, CPU, StartTime, Path | Format-Table | Out-File $log -Append
"=== DONE ===" | Out-File $log -Append
