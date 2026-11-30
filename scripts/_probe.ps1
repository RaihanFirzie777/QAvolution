$sdk="$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME="C:\Users\90187245\jdk\jdk-17.0.21.1+2"
$a="$sdk\cmdline-tools\latest\bin\android.exe"
& $a sdk install --help *>&1 | Out-File c:\Project_Hackathon_Kiro\probe.log
'--- list' | Out-File c:\Project_Hackathon_Kiro\probe.log -Append
& $a sdk list --all *>&1 | Select-String -Pattern 'android-37|build-tools.37|ndk.27|licen' | Out-File c:\Project_Hackathon_Kiro\probe.log -Append
'--- done' | Out-File c:\Project_Hackathon_Kiro\probe.log -Append
