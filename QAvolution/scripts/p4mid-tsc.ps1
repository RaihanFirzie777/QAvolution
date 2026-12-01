$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
Set-Location c:\Project_Hackathon_Kiro\QAvolution
& { node node_modules\typescript\bin\tsc --noEmit; "TSC EXIT $LASTEXITCODE" } *> c:\Project_Hackathon_Kiro\p4mid-tsc.log
