$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
$env:CI = '1'
$log = 'c:\Project_Hackathon_Kiro\phase4-install.log'
Set-Location 'c:\Project_Hackathon_Kiro\QAvolution'
"=== expo install ===" | Out-File $log -Encoding utf8
& npx.cmd expo install expo-image-picker expo-video expo-file-system *>&1 | Out-File $log -Append -Encoding utf8
"exit=$LASTEXITCODE" | Out-File $log -Append -Encoding utf8
"=== expo-doctor ===" | Out-File $log -Append -Encoding utf8
& npx.cmd expo-doctor *>&1 | Out-File $log -Append -Encoding utf8
"exit=$LASTEXITCODE" | Out-File $log -Append -Encoding utf8
"=== DONE ===" | Out-File $log -Append -Encoding utf8
