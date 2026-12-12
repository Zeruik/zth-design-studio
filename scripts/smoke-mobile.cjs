// Chromium mobile emulation. Does not emulate Android native file dialogs or signing.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),http=require('node:http');
const {spawnSync}=require('node:child_process');
if(!process.versions.electron){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'zth-mobile-check-'));
 try{
  const run=spawnSync(require('electron'),[__filename,profile],{stdio:'inherit',windowsHide:true,timeout:290000});
  if(run.error)throw run.error;
  process.exitCode=run.status??1;
 }finally{
  if(path.dirname(profile)===os.tmpdir()&&/^zth-mobile-check-\w{6}$/.test(path.basename(profile))){
   fs.rmSync(profile,{recursive:true,force:true,maxRetries:4});
  }
 }
 return;
}
const {app,BrowserWindow}=require('electron');
app.setPath('userData',process.argv[2]);
app.disableHardwareAcceleration();
const root=path.resolve(__dirname,'../app');
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){
  res.writeHead(404);res.end();return;
 }
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const profileUA='Mozilla/5.0 (Linux; Android 14; Mobile; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36';
async function test(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/index.html';
 const open=()=>{
  const win=new BrowserWindow({show:false,useContentSize:true,width:390,height:844,webPreferences:{offscreen:true,backgroundThrottling:false,sandbox:true}});
  win.webContents.setUserAgent(profileUA);
  return win;
 };
 let win=open();
 const js=expr=>win.webContents.executeJavaScript(expr);
 const send=(name,args)=>win.webContents.debugger.sendCommand(name,args);
 async function until(expr){
  for(let i=0;i<160;i++){if(await js(expr))return;await delay(125);}
  throw Error('Timed out waiting for '+expr+' '+await js("document.querySelector('#bootMessage')?.textContent"));
 }
 async function screen(width,height){
  win.setContentSize(width,height);
  await delay(300);
  await send('Emulation.setDeviceMetricsOverride',{mobile:true,width,height,deviceScaleFactor:1,dontSetVisibleSize:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await delay(350);
 }
 async function boot(){
  console.log('Launching isolated Chromium page');
  await win.loadURL(url);
  win.webContents.debugger.attach('1.3');
  console.log('Editor loaded');
  await screen(390,844);
  console.log('Emulation enabled');
  await until('!!(window.ZTH_READY&&window.ZTH_STUDIO)');
  await until('innerWidth===390&&innerHeight===844&&navigator.maxTouchPoints>0');
 }
 async function shot(name){
  await delay(450);
  fs.mkdirSync('qa',{recursive:true});
  fs.writeFileSync('qa/mobile-simulation-'+name+'.png',(await win.webContents.capturePage()).toPNG());
 }
 async function tap(selector){
  console.log('Tap',selector);
  const query='document.querySelector('+JSON.stringify(selector)+')';
  await until(query+' && !'+query+'.disabled');
  await js(query+'.scrollIntoView({block:"center",behavior:"instant"})');
  await delay(260);
  const point=await js(`(()=>{const el=${query},r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return el.contains(document.elementFromPoint(x,y))?{x,y}:null})()`);
  assert.ok(point,'Control not reachable by touch: '+selector);
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await delay(200);
 }
 const titles='ZTH_EDITOR.getProject().pages.map(p=>p.canvas.objects.find(o=>o.role==="title")?.text)';
 const original=['星际回声','星际回声','星际回声'],updated=['创意工坊','星际回声','创意工坊'];
 const expect=async names=>until('!ZTH_EDITOR.isBusy() && JSON.stringify('+titles+')==='+JSON.stringify(JSON.stringify(names)));
 await boot();
 await tap('.st-hero-actions .primary');
 await tap('.st-formats button:nth-child(2)');
 await tap('.st-formats button:nth-child(3)');
 await tap('#posterStudio .st-foot button');
 await expect(original);
 await tap('.st-all');await tap('.st-open-replace');
 for(const [i,value] of ['星际回声','创意工坊'].entries()){
  await tap('#studioReplace .st-find > input:nth-child('+(i+1)+')');
  await send('Input.insertText',{text:value});
 }
 await until('document.querySelectorAll(".st-hit").length===3');
 await tap('.st-hit:nth-child(2) input');
 await shot('portrait');
 await screen(844,390);await until('innerWidth===844&&innerHeight===390');
 await shot('landscape');
 await tap('#studioReplace .st-foot button');
 await expect(updated);
 await tap('#pageBoard .st-close');
 await screen(390,844);
 await tap('#undoBtn');await expect(original);
 await tap('#redoBtn');await expect(updated);
 await js('ZTH_WORKS.save(true).then(()=>true)');
 const id=await js('ZTH_EDITOR.getProject().workId');
 const previous=win;win=open();previous.destroy();await boot();await expect(updated);
 assert.equal(await js('ZTH_EDITOR.getProject().workId'),id);
 await shot('restored');
 await js(`window.downloaded=null;ZTH_EDITOR.download=async blob=>{
   const zip=await JSZip.loadAsync(blob,{checkCRC32:true});window.downloaded=Object.keys(zip.files);
  };true`);
 await tap('#exportBtn');await tap('.st-bulk button:last-child');
 await until('!!window.downloaded');
 assert.deepEqual(await js('window.downloaded'),['01.png','02.png','03.png']);
 await until('!document.querySelector("#exportDialog").open');
 await js('window.downloaded=null');
 await tap('#exportBtn');
 await js(`const field=document.querySelector('.st-range input');field.value='3，1';field.dispatchEvent(new Event('input'));true`);
 await tap('.st-bulk button:last-child');
 await until('!!window.downloaded');
 assert.deepEqual(await js('window.downloaded'),['01-p3.png','02-p1.png']);
 console.log('Passed Chromium mobile simulation: touch, rotation, 3 pages, selective replace, undo, redo, IndexedDB reopen, PNG ZIP.');
}
const timeout=setTimeout(()=>app.exit(2),270000);
app.whenReady().then(test).then(()=>{clearTimeout(timeout);app.exit(0);}).catch(error=>{console.error(error);app.exit(1);});
