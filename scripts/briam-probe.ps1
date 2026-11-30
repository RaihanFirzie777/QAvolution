# Probe BRIAM (OpenAM) WITHOUT credentials. Logs to briam-probe.log.
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$log = 'c:\Project_Hackathon_Kiro\briam-probe.log'
"START $(Get-Date)" | Out-File -Encoding utf8 $log
$base = 'https://am.bri.co.id/openam'
$hdr = @{ 'Accept-API-Version' = 'resource=2.0, protocol=1.0' }

function Probe($label, $method, $url, $body) {
  "--- $label : $method $url" | Out-File -Append -Encoding utf8 $log
  try {
    $p = @{ Uri = $url; Method = $method; Headers = $hdr; UseBasicParsing = $true; TimeoutSec = 30; ContentType = 'application/json' }
    if ($method -eq 'POST') { $p.Body = $body }
    $r = Invoke-WebRequest @p
    $t = ([string]$r.Content) -replace '"authId":"[^"]*"','"authId":"<redacted>"'
    "STATUS $($r.StatusCode)" | Out-File -Append -Encoding utf8 $log
    $t.Substring(0, [Math]::Min(2000, $t.Length)) | Out-File -Append -Encoding utf8 $log
    return [int]$r.StatusCode
  } catch {
    $code = 0
    $t = ''
    if ($_.Exception.Response) {
      $code = [int]$_.Exception.Response.StatusCode
      try {
        $sr = New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())
        $t = $sr.ReadToEnd()
      } catch {}
    }
    "STATUS $code EXCEPTION: $($_.Exception.Message)" | Out-File -Append -Encoding utf8 $log
    $t = $t -replace '"authId":"[^"]*"','"authId":"<redacted>"'; if ($t) { $t.Substring(0, [Math]::Min(2000, $t.Length)) | Out-File -Append -Encoding utf8 $log }
    return $code
  }
}

[void](Probe 'a serverinfo' 'GET' "$base/json/serverinfo/*" $null)
$c = Probe 'b authenticate (realm root)' 'POST' "$base/json/realms/root/authenticate" ''
if ($c -eq 400 -or $c -eq 404) {
  [void](Probe 'c authenticate (no realm)' 'POST' "$base/json/authenticate" '')
}
"DONE $(Get-Date)" | Out-File -Append -Encoding utf8 $log
