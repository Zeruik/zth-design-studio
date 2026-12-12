# CI-only lifecycle check on a fresh, disposable GitHub-hosted Windows VM.
# NSIS /S and /D select a custom location, without automating licence dialogs.
param([string]$Candidate)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if (!$IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ne 'Zeruik/zth-design-studio') {
    throw 'Requires this project on a disposable GitHub-hosted Windows runner.'
}
$dir=Join-Path $env:RUNNER_TEMP ('zth-cycle-'+[guid]::NewGuid().ToString('N').Substring(0,8))
$programKey='HKCU:\Software\ZeroToHand\DesignStudio'
$uninstallKey='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ZTHDesignStudio'
$projectKey='HKCU:\Software\Classes\ZTHPosterProject'
$extensionKey='HKCU:\Software\Classes\.zthpmsj'
$desktop=[Environment]::GetFolderPath('DesktopDirectory')
$menu=Join-Path ([Environment]::GetFolderPath('Programs')) 'ZTH Design Studio'
$links=@("$desktop\ZTH-平面设计器.lnk","$menu\ZTH-平面设计器.lnk","$menu\卸载 Uninstall.lnk")
$profileRoot=Join-Path $env:APPDATA 'ZTH-平面设计器'
$report=Join-Path $PWD 'qa-output\windows-acceptance.txt'
[void](New-Item -ItemType Directory -Path $dir)
[void](New-Item -ItemType Directory -Force -Path 'qa-output')
function Record-Check([string]$Message) {
    Write-Host "PASS $Message"
    Add-Content -LiteralPath $report -Value $Message -Encoding utf8
}
function Assert-Unregistered {
    foreach ($entry in (@($programKey,$uninstallKey,$projectKey,$extensionKey)+$links)) {
        if (Test-Path -LiteralPath $entry) {throw "Unexpected registration or shortcut $entry"}
    }
}
Assert-Unregistered
if (Test-Path -LiteralPath $profileRoot) {throw 'A pre-existing profile was found.'}

$setup=@{}
function Confirm-Setup([string]$Version,[string]$File,[string]$Digest) {
    $hash=(Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash
    if ($hash -ne $Digest) {throw "SHA256 verification failed for $Version"}
    $setup[$Version]=$File
    Record-Check "Verified setup $Version SHA256 $hash"
}
function Get-OfficialSetup([string]$Version,[string]$Digest) {
    $name="ZTH-Design-Studio-$Version-Setup.exe"
    $file=Join-Path $dir $name
    curl.exe -fsSL --proto '=https' --retry 3 --max-time 180 --output $file "https://github.com/Zeruik/zth-design-studio/releases/download/v$Version/$name"
    if ($LASTEXITCODE -ne 0) {throw "Failed to download $name"}
    Confirm-Setup $Version $file $Digest
}
Get-OfficialSetup '4.0.0' 'dcc5114febb72548e38def4ed89da142a42058875e1f719ee61b4fbb8d736fe5'
Get-OfficialSetup '5.0.0' '11dedd0761cf3247e6c6f08bd34acdec772439bcd332646440ddf7db9e6fe7d7'
if ($Candidate) {
    $version=(Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).version
    $filename="ZTH-Design-Studio-$version-Setup.exe"
    $file=Join-Path $Candidate $filename
    $parts=(Get-Content -Raw -LiteralPath "$file.sha256").Trim() -split '\s+'
    if ($parts.Count -ne 2 -or $parts[1] -ne $filename -or $version -in @('4.0.0','5.0.0')) {throw 'Unexpected candidate'}
    Confirm-Setup $version $file $parts[0]
}

function Show-SetupDiagnostics([int]$SetupId) {
    # Read only the isolated test installer's messages. Never press a dialog button.
    try {
        Add-Type -AssemblyName UIAutomationClient
        $uia=[System.Windows.Automation.AutomationElement]
        $matchesSetup=[System.Windows.Automation.PropertyCondition]::new($uia::ProcessIdProperty,$SetupId)
        $windows=$uia::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children,$matchesSetup)
        foreach ($window in $windows) {
            Write-Host "Installer window $($window.Current.Name)"
            $controls=$window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
            foreach ($control in $controls) {
                if ($control.Current.Name) {Write-Host "Control $($control.Current.Name)"}
            }
        }
    } catch {Write-Warning "Dialog diagnostics unavailable: $_"}
    Get-ItemProperty -LiteralPath $uninstallKey -ErrorAction SilentlyContinue | Select-Object DisplayVersion,InstallLocation | Out-Host
}
function Invoke-Setup([string]$Executable,[string]$Options) {
    $p=Start-Process -FilePath $Executable -ArgumentList $Options -WindowStyle Hidden -PassThru
    if (!$p.WaitForExit(65000)) {
        Show-SetupDiagnostics $p.Id
        if (!$p.WaitForExit(15000)) {throw "Installer timed out $Executable"}
    }
    if ($p.ExitCode -ne 0) {throw "Installer failed $Executable with exit $($p.ExitCode)"}
}
function Install-Editor([string]$Version,[string]$Destination,[switch]$Upgrade) {
    # NSIS parses /D= as the final unquoted command-line tail, including spaces.
    $options=if ($Upgrade) {'/S'} else {"/S /D=$Destination"}
    if ($Upgrade) {
        # The last Chromium helper may still be exiting after the main window closes.
        $deadline=(Get-Date).AddSeconds(25)
        do {
            Start-Sleep -Milliseconds 500
            try {
                $file=[IO.File]::Open("$Destination\ZTH Design Studio.exe",'Open','ReadWrite','None')
                $file.Dispose()
                break
            } catch {
                if ((Get-Date) -ge $deadline) {throw}
            }
        } while ($true)
        Start-Sleep -Seconds 2
    }
    Invoke-Setup $setup[$Version] $options
    $metadata=Get-ItemProperty -LiteralPath $uninstallKey
    $expectedExe=Join-Path $Destination 'ZTH Design Studio.exe'
    if ($metadata.DisplayVersion -ne $Version -or $metadata.InstallLocation -ne $Destination -or
        (Get-ItemPropertyValue -LiteralPath $programKey -Name InstallDir) -ne $Destination -or
        (Get-Item -LiteralPath $extensionKey).GetValue('') -ne 'ZTHPosterProject' -or
        (Get-Item -LiteralPath "$projectKey\shell\open\command").GetValue('') -ne ('"'+$expectedExe+'" "%1"')) {throw "Registration mismatch for $Version"}
    foreach ($entry in (@($expectedExe,"$Destination\Uninstall.exe","$Destination\zth-install.ini")+$links)) {
        if (!(Test-Path -LiteralPath $entry -PathType Leaf)) {throw "Missing $entry"}
    }
    Record-Check "Installed $Version, remembered location=$Upgrade, path=$Destination, links and file association present"
}
function Uninstall-Editor([string]$Destination) {
    Invoke-Setup "$Destination\Uninstall.exe" '/S'
    # NSIS re-launches the uninstaller from TEMP before deleting itself.
    $until=(Get-Date).AddSeconds(60)
    while ((Test-Path -LiteralPath $Destination) -and (Get-Date) -lt $until) {Start-Sleep -Milliseconds 250}
    if (Test-Path -LiteralPath $Destination) {
        Get-ChildItem -LiteralPath $Destination -Recurse -Force | Select-Object -First 20 FullName
        throw 'Program files left behind'
    }
    Assert-Unregistered
    Record-Check 'Uninstalled, no installation directory, links, association or registration left'
}

# Exercise the installed executable against its default profile in the ephemeral VM.
$probe=@'
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict');
const [exe,version,record,mode]=process.argv.slice(2);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const child=cp.spawn(exe,['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 let endpoint,log='',socket,next=0;
 for(const s of [child.stdout,child.stderr])s.on('data',b=>{
   log=(log+b).slice(-8192);const m=log.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
   if(m)endpoint='http://127.0.0.1:'+m[1];
 });
 const deadline=Date.now()+90000;
 const check=()=>{if(Date.now()>deadline||child.exitCode!==null)throw Error('Editor did not launch: '+log.slice(-400))};
 async function evaluate(expression){
   const id=++next;
   return new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('Editor operation timed out')),45000);
     function receive(e){
       const msg=JSON.parse(e.data);if(msg.id!==id)return;
       clearTimeout(timeout);socket.removeEventListener('message',receive);
       const err=msg.error||msg.result.exceptionDetails;
       if(err)reject(Error(err.exception?.description||err.text||err.message));else resolve(msg.result.result.value);
     }
     socket.addEventListener('message',receive);
     socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
   });
 }
 let closed=false;
 try{
   let page;
   while(!page){
     check();await delay(200);
     if(endpoint)try{page=(await(await fetch(endpoint+'/json/list')).json()).find(p=>p.type==='page'&&p.url.startsWith('file:'));}catch{}
   }
   socket=new WebSocket(page.webSocketDebuggerUrl);
   await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
   while(!await evaluate('window.ZTH_READY===true')){check();await delay(200)}
   async function verify(workId){
      const E=ZTH_EDITOR,W=ZTH_WORKS;
      if(!workId){
        await E.newBlank(true);
        E.add(new fabric.Textbox('QA V4',{left:50,top:80,width:600,fontSize:64,fontFamily:'ZTH Sans'}));
        await E.whenIdle();await W.save(true);
        E.add(new fabric.Textbox('QA draft',{left:50,top:300,width:600,fontSize:64,fontFamily:'ZTH Sans'}));
        await E.whenIdle();await W.save();workId=E.getProject().workId;
      }
      const saved=await E.dbGet('work:'+workId);
      if(!saved||!saved.revisions?.length)throw Error('Work or revision lost');
      // Opening a work also snapshots the current draft, so verify the
      // original manual checkpoint by content instead of ordering.
      const revisions=await Promise.all(saved.revisions.map(r=>W.expand(r.document)));
      await W.openDocument(saved.document);await E.whenIdle();E.canvas.renderAll();
      const p=E.getProject(),texts=doc=>doc.pages[0].canvas.objects.map(o=>o.text);
      return {workId:p.workId,version:p.appVersion,revisions:revisions.map(texts),draft:texts(p),png:E.canvas.toDataURL({format:'png'}).length};
   }
   const id=mode==='seed'?null:fs.readFileSync(record,'utf8');
   const result=await evaluate('('+verify.toString()+')('+JSON.stringify(id)+')');
   assert.equal(result.version,version);assert.ok(result.png>1000);
   assert.ok(result.revisions.some(r=>r.length===1&&r[0]==='QA V4'),'Original V4 manual checkpoint missing');
   assert.deepEqual(result.draft,['QA V4','QA draft']);
   if(id)assert.equal(result.workId,id);else fs.writeFileSync(record,result.workId,{flag:'wx'});
   socket.send(JSON.stringify({id:++next,method:'Runtime.evaluate',params:{expression:'window.close()'}}));
   const until=Date.now()+30000;
   while(child.exitCode===null&&Date.now()<until)await delay(100);
   assert.equal(child.exitCode,0,'Application did not close normally');closed=true;
 }finally{
   socket?.close();
   if(!closed&&child.exitCode===null)child.kill();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
'@
function Test-Editor([string]$Version,[string]$Destination,[string]$Mode='reopen') {
    $probe | node - "$Destination\ZTH Design Studio.exe" $Version "$dir\work-id.txt" $Mode
    if ($LASTEXITCODE -ne 0) {throw "Installed editor probe failed at $Version"}
    Record-Check "Launched $Version, $Mode, verified the draft, checkpoint and rendering, closed normally"
}
$first=Join-Path $dir '安装 测试\ZTH Design Studio'
$second=Join-Path $dir '重新 安装\ZTH Design Studio'
Install-Editor '4.0.0' $first
Test-Editor '4.0.0' $first 'seed'
Test-Editor '4.0.0' $first
Install-Editor '5.0.0' $first -Upgrade
Test-Editor '5.0.0' $first
$last='5.0.0'
if ($Candidate) {
    Install-Editor $version $first -Upgrade
    Test-Editor $version $first
    $last=$version
}
Uninstall-Editor $first
Install-Editor $last $second
Test-Editor $last $second
Uninstall-Editor $second
Record-Check 'Lifecycle complete. GitHub discards this synthetic profile with the runner.'
