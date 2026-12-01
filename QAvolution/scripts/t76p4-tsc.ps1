$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
Set-Location "c:\Project_Hackathon_Kiro\QAvolution"
$log = "c:\Project_Hackathon_Kiro\t76p4.log"
cmd /c "node node_modules\typescript\bin\tsc --noEmit > `"$log`" 2>&1"
$code = $LASTEXITCODE
Add-Content -Path $log -Value "EXIT=$code"
