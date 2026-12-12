'use strict';
// Test only the native archive extracted in a disposable CI directory.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const assert=require('node:assert/strict'),{setTimeout:delay}=require('node:timers/promises');
const version=require('../package.json').version;
if(process.env.GITHUB_ACTIONS!=='true'||!process.env.RUNNER_TEMP)throw Error('CI only');
const profile=fs.realpathSync(fs.mkdtempSync(path.join(process.env.RUNNER_TEMP,'zth-作品 ')));
async function exercise(binary,prior){
 const args=['--zth-profile-dir='+profile,'--user-data-dir='+profile,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0'];
 const proc=cp.spawn(binary,args,{stdio:['ignore','pipe','pipe']});
 let log='',endpoint,socket,error;
 proc.on('error',e=>error=e);
 for(const stream of [proc.stdout,proc.stderr])stream.on('data',b=>{
  log=(log+b).slice(-5000);
  const match=log.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
  if(match)endpoint='http://127.0.0.1:'+match[1];
 });
 const deadline=Date.now()+80000;
 try{
  let page;
  while(Date.now()<deadline){
   if(error||proc.exitCode!==null||proc.signalCode)throw error||Error(log);
   if(endpoint){
    try{page=(await (await fetch(endpoint+'/json/list')).json()).find(p=>p.type==='page'&&p.url.startsWith('file:'));}catch{}
    if(page)break;
   }
   await delay(200);
  }
  if(!page)throw Error('Editor endpoint missing '+log);
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
  let id=0;
  const evaluate=expression=>new Promise((ok,fail)=>{
   const n=++id;
   const timer=setTimeout(()=>fail(Error('Evaluation timeout')),30000);
   socket.onmessage=e=>{
    const reply=JSON.parse(e.data);
    if(reply.id!==n)return;
    clearTimeout(timer);
    if(reply.error||reply.result.exceptionDetails)return fail(Error(JSON.stringify(reply.error||reply.result.exceptionDetails).slice(0,900)));
    ok(reply.result.result.value);
   };
   socket.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));
  });
  while(!await evaluate('window.ZTH_READY===true')){
   if(Date.now()>deadline)throw Error('Editor not ready '+log);
   await delay(150);
  }
  const result=await evaluate(`(async()=>{
   const E=ZTH_EDITOR,prior=${JSON.stringify(prior)};
   if(prior){
    const record=await E.dbGet('work:'+prior);
    await ZTH_WORKS.openDocument(record.document);
   }else{
    await E.newBlank(true);
    await E.insertSeries([0,2].map(format=>ZTH_POSTERS.build(fabric,{style:1,format,copy:['离线测试','LOCAL','ZTH','2026']})));
    await E.undo();if(E.getPages().length!==1)throw Error('Undo failed');
    await E.redo();
    await ZTH_WORKS.save(true);
   }
   await E.whenIdle();E.canvas.renderAll();
   const p=E.getProject();
   return {pages:p.pages.length,version:p.appVersion,title:p.pages[0].canvas.objects.find(o=>o.role==='title')?.text,
    bytes:E.canvas.toDataURL({format:'png'}).length,id:p.workId};
  })()`);
  assert.equal(result.pages,2);assert.equal(result.version,version);
  assert.equal(result.title,'离线测试');assert.ok(result.bytes>5000);assert.ok(result.id);
  console.log(prior?'Reopen passed':'Render, undo, redo and save passed',version);
  await evaluate('setTimeout(()=>window.close(),100);true');
  for(let n=0;n<200&&proc.exitCode===null;n++)await delay(100);
  assert.equal(proc.exitCode,0,log);
  return result.id;
 }finally{
  socket?.close();
  if(proc.exitCode===null&&!proc.signalCode)proc.kill();
 }
}
(async()=>{
 const first=await exercise(process.argv[2],null);
 await exercise(process.argv[3]||process.argv[2],first);
})().catch(error=>{console.error(error);process.exitCode=1;});
