$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
Set-Location c:\Project_Hackathon_Kiro\QAvolution
cmd /c "node node_modules\typescript\bin\tsc --noEmit > c:\Project_Hackathon_Kiro\t72p4.log 2>&1"
Add-Content c:\Project_Hackathon_Kiro\t72p4.log "EXIT:$LASTEXITCODE"
