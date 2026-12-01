$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
$env:CI = '1'
Set-Location c:\Project_Hackathon_Kiro\QAvolution
& { npx.cmd jest --watchAll=false src/services/__tests__/evidenceStorage; "JEST EXIT $LASTEXITCODE" } *> c:\Project_Hackathon_Kiro\t32p4.log
