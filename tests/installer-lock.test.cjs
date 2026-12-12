'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync,spawn}=require('node:child_process');
const {setTimeout:wait}=require('node:timers/promises');
const policy=fs.readFileSync('build/installer-policy.nsh','utf8');
test('installer policy dialogs have non-interactive defaults, with cancellation on a lock',()=>{
  const prompts=policy.split(/\r?\n/).filter(line=>/^\s*MessageBox /.test(line));
  assert.ok(prompts.length);
  for(const prompt of prompts)assert.match(prompt,prompt.includes('MB_RETRYCANCEL')?/\/SD IDCANCEL IDRETRY/:/\/SD IDOK$/);
});
test('silent NSIS waits for a transient lock and refuses a persistent lock without changing files',
  {skip:process.platform!=='win32',timeout:45000},async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'zth-lock-fixture-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:200}));
  const target=path.join(root,'锁 测试');
  fs.mkdirSync(target);
  const exe=path.join(target,'ZTH Design Studio.exe'),marker=path.join(root,'probe-started');
  fs.writeFileSync(exe,'fixture bytes');
  fs.writeFileSync(path.join(root,'installer-policy.nsh'),policy);
  for(const file of ['validate-directories.nsh','rollback-files.nsh'])fs.writeFileSync(path.join(root,file),'');
  const nsis=process.env.ZTH_MAKENSIS
    ?{path:process.env.ZTH_MAKENSIS,env:{NSISDIR:process.env.ZTH_NSIS_DIR||path.dirname(process.env.ZTH_MAKENSIS)}}
    :await require('app-builder-lib/out/toolsets/windows.js').getMakeNsisPath('0.0.0');
  // Probe the unmodified production check only. No installation, registry or shortcut writes.
  fs.writeFileSync(path.join(root,'probe.nsi'),String.raw`Unicode true
Name "ZTH file lock probe"
OutFile "probe.exe"
RequestExecutionLevel user
SilentInstall silent
!include "LogicLib.nsh"
!include "installer-policy.nsh"
Section
 StrCpy $INSTDIR "$EXEDIR\锁 测试"
 FileOpen $1 "$EXEDIR\probe-started" w
 FileClose $1
 Call CheckNotRunning
 FileOpen $1 "$EXEDIR\probe-ok" w
 FileClose $1
SectionEnd
`);
  const build=spawnSync(nsis.path,['-INPUTCHARSET','UTF8','probe.nsi'],{cwd:root,windowsHide:true,encoding:'utf8',env:{...process.env,...nsis.env}});
  assert.equal(build.status,0,build.stdout+build.stderr);
  const probe=path.join(root,'probe.exe'),ok=path.join(root,'probe-ok');
  const lock=fs.openSync(exe,'r');
  try{
    const blocked=spawnSync(probe,['/S'],{windowsHide:true,timeout:15000});
    assert.ifError(blocked.error);assert.equal(blocked.status,32);
    assert.ok(fs.existsSync(marker));assert.equal(fs.existsSync(ok),false);
    fs.unlinkSync(marker);
  }finally{fs.closeSync(lock);}
  const temporary=fs.openSync(exe,'r');
  const child=spawn(probe,['/S'],{windowsHide:true,timeout:15000});
  const result=new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});
  try{
    const deadline=Date.now()+8000;
    while(!fs.existsSync(marker)&&child.exitCode===null&&Date.now()<deadline)await wait(50);
    await wait(600);
    assert.ok(fs.existsSync(marker));assert.equal(child.exitCode,null);assert.equal(fs.existsSync(ok),false);
  }finally{fs.closeSync(temporary);}
  assert.equal(await result,0);assert.ok(fs.existsSync(ok));
  assert.equal(fs.readFileSync(exe,'utf8'),'fixture bytes');
});
