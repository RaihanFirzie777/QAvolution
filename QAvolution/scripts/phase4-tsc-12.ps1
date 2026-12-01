$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
Set-Location "c:\Project_Hackathon_Kiro\QAvolution"
npx.cmd tsc --noEmit *> "c:\Project_Hackathon_Kiro\phase4-tsc-12.log"
"exit $LASTEXITCODE" | Add-Content "c:\Project_Hackathon_Kiro\phase4-tsc-12.log"
