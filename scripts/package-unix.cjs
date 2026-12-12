'use strict';
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {build,Platform,Arch}=require('electron-builder');
const {verifyWindowsPayload:verifyEditorPayload}=require('./verify-windows-payload.cjs');
const {version,name,build:{productName}}=require('../package.json');
const mac=process.platform==='darwin',arch=process.arch;
const stem='ZTH-Design-Studio-'+version+'-'+(mac?'macOS':'Linux')+'-'+arch;
const stage=path.resolve('release/unix-stage'),dest=path.resolve('release/unix');
const run=(cmd,...args)=>execFileSync(cmd,args,{stdio:'inherit'});
const read=(cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
const put=(file,text,mode=0o644)=>{
 fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text,{mode});
};
const artifact=ext=>path.join(dest,stem+ext);
function checksum(ext){
 const hash=crypto.createHash('sha256').update(fs.readFileSync(artifact(ext))).digest('hex');
 put(artifact(ext)+'.sha256',hash+'  '+stem+ext+'\n');
}
function linux(folder){
 const exe=path.join(folder,name);
 const elf=fs.readFileSync(exe).readUInt16LE(18);
 if(elf!==(arch==='x64'?62:183))throw Error('Unexpected ELF architecture');
 const versions=fs.readdirSync(folder).filter(n=>n===name||n.endsWith('.so')||n==='chrome-sandbox')
   .flatMap(n=>[...read('readelf','--version-info','--wide',path.join(folder,n)).matchAll(/\bGLIBC_(\d+\.\d+(?:\.\d+)?)\b/g)].map(m=>m[1]));
 const libc=versions.sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1);
 if(!libc)throw Error('Failed to detect minimum glibc ABI');
 const launcher=path.join(folder,'AppRun');
 put(launcher,fs.readFileSync('scripts/unix-launch.sh','utf8').replaceAll('@GLIBC@',libc).replaceAll('@ARCH@',arch),0o755);
 console.log('ELF glibc floor',libc,'runner',read('getconf','GNU_LIBC_VERSION'));
 run(launcher,'--check');
 // Probe the real launcher logic with synthetic architecture and libc reports.
 const check=fs.readFileSync(launcher,'utf8').split('check() {')[1].split('\n}')[0];
 for(const [label,cpu,abi,ok] of [
  ['Kylin',arch==='arm64'?'aarch64':'x86_64',libc,true],
  ['UOS',arch==='arm64'?'aarch64':'x86_64','2.17',false],
  ['UOS',arch==='arm64'?'aarch64':'x86_64','2.99',true],
  ['Kylin','loongarch64','2.99',false]
 ]){
  const result=require('node:child_process').spawnSync('sh',['-c','check() {'+check+'\n}\ncheck "$@"','probe',arch,cpu,libc,abi]);
  if((result.status===0)!==ok)throw Error('Bad '+label+' simulated compatibility result');
  console.log('Simulated',label,cpu,abi,ok?'accepted':'rejected');
 }
 const root=path.join(stage,'debian'),payload=path.join(root,'opt',name);
 fs.mkdirSync(path.dirname(payload),{recursive:true});
 fs.renameSync(folder,payload);
 fs.chmodSync(path.join(payload,'chrome-sandbox'),0o755);
 fs.copyFileSync('app/assets/app-icon.png',path.join(payload,'icon.png'));
 fs.copyFileSync('docs/UNIX.md',path.join(payload,'README.md'));
 fs.copyFileSync('LICENSE',path.join(payload,'LICENSE-ZTH.txt'));
 run('tar','-czf',artifact('.tar.gz'),'-C',path.dirname(payload),name);
 checksum('.tar.gz');
 put(path.join(root,'usr/share/applications/'+name+'.desktop'),`[Desktop Entry]
Type=Application
Name=ZTH Design Studio
Name[zh_CN]=ZTH 平面设计器
GenericName=Graphic design
GenericName[zh_CN]=平面设计
Exec=/opt/${name}/AppRun %f
Icon=/opt/${name}/icon.png
Categories=Graphics;VectorGraphics;
MimeType=application/x-zth-project;
Terminal=false
StartupNotify=true
`);
 put(path.join(root,'usr/share/mime/packages/'+name+'.xml'),`<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/x-zth-project">
    <comment>ZTH Design Studio project</comment>
    <comment xml:lang="zh_CN">ZTH 平面设计工程</comment>
    <glob pattern="*.zthpmsj"/>
  </mime-type>
</mime-info>
`);
 const debArch=arch==='x64'?'amd64':'arm64';
 const size=read('du','-sk',root).split(/\s/)[0];
 put(path.join(root,'DEBIAN/control'),`Package: ${name}
Version: ${version}
Architecture: ${debArch}
Maintainer: ZeroToHand Studio <126167075+Zeruik@users.noreply.github.com>
Section: graphics
Priority: optional
Installed-Size: ${size}
Depends: libc6 (>= ${libc}), libgtk-3-0 | libgtk-3-0t64, libnss3, libxss1, libasound2 | libasound2t64, libgbm1, libx11-6, libxkbcommon0, libxcomposite1, libxdamage1, libxrandr2, libatk-bridge2.0-0 | libatk-bridge2.0-0t64, libdrm2, libxfixes3, libcups2 | libcups2t64
Homepage: https://github.com/Zeruik/zth-design-studio
Description: Offline multi-page graphic design studio
`);
 run('dpkg-deb','--root-owner-group','-Zxz','-z4','--build',root,artifact('.deb'));
 run('dpkg-deb','--info',artifact('.deb'));
 checksum('.deb');
}
async function main(){
 if(!['linux','darwin'].includes(process.platform)||!['x64','arm64'].includes(arch))throw Error('Native Linux or macOS build required');
 if(process.env.GITHUB_ACTIONS==='true'&&process.argv[2]!==arch)throw Error('Runner architecture mismatch');
 require('./sync-legal.cjs');
 fs.mkdirSync(dest,{recursive:true});
 const config={directories:{output:stage},npmRebuild:false};
 if(mac){
  config.mac={identity:null,icon:'app/assets/app-icon.png',category:'public.app-category.graphics-design'};
  config.fileAssociations=[{ext:'zthpmsj',name:'ZTH Design Studio Project',role:'Editor'}];
 }
 else config.linux={executableName:name,category:'Graphics'};
 await build({targets:(mac?Platform.MAC:Platform.LINUX).createTarget(['dir'],Arch[arch]),config,publish:'never'});
 const folder=path.join(stage,fs.readdirSync(stage).find(n=>mac?n.startsWith('mac')&&fs.existsSync(path.join(stage,n,productName+'.app')):n.endsWith('-unpacked')));
 const app=path.join(folder,productName+'.app');
 const archive=mac?path.join(app,'Contents/Resources/app.asar'):path.join(folder,'resources/app.asar');
 console.log('Verified ASAR files',verifyEditorPayload(archive,process.cwd()));
 if(mac){
  run('lipo',path.join(app,'Contents/MacOS',productName),'-verify_arch',arch==='x64'?'x86_64':'arm64');
  run('codesign','--force','--deep','--sign','-',app);
  run('codesign','--verify','--deep','--strict',app);
  run('ditto','-c','-k','--keepParent',app,artifact('.zip'));
  checksum('.zip');
 }else linux(folder);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
