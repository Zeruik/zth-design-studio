(function(){
'use strict';
const P=window.ZTH_POSTERS, $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text)n.textContent=text;return n;};
function button(text,fn,cls=''){
 const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
}
function modal(title,id){
 const d=el('dialog','studio-modal');d.id=id;d.setAttribute('aria-label',title);
 const head=el('div','st-head'),close=button('×',()=>d.close(),'st-close');
 close.setAttribute('aria-label','关闭');head.append(el('strong','',title),close);d.append(head);
 document.body.append(d);return d;
}
async function paint(page,limit){
 const scale=Math.min(limit/page.width,limit/page.height);
 const canvas=new fabric.StaticCanvas(document.createElement('canvas'),{
  width:Math.round(page.width*scale),height:Math.round(page.height*scale),enableRetinaScaling:false,renderOnAddRemove:false});
 try{
  await canvas.loadFromJSON(page.canvas);canvas.setZoom(scale);canvas.renderAll();
  return canvas.toCanvasElement(1);
 }finally{await canvas.dispose();}
}
function start(){
 if(!window.ZTH_WORKSPACE){if(!$('bootMessage')?.textContent.includes('失败'))requestAnimationFrame(start);return;}
 const E=window.ZTH_EDITOR;
 const state={style:0,palette:0,format:0,seed:0,copy:P.samples[0].slice()};
 const make=format=>P.build(fabric,{...state,format});
 const styleColors=[0,2,1,4];
 const hero=document.querySelector('.v4-empty-canvas');
 hero.classList.add('st-welcome');
 const heroPoster=button('',()=>open(),'st-cover'),heroActions=el('div','st-hero-actions');
 heroPoster.setAttribute('aria-label','编辑示例文案与配色');
 const enter=button('设计系列海报  ↗',()=>open(),'primary');
 const blank=button('从空白开始',()=>{dismissed=true;updateHome();});
 const heroLine=el('div','st-hero-line'),heroName=el('span'),next=button('换一款  →',()=>{
  choose((state.style+1)%4,true);drawHome();
 });
 heroLine.append(heroName,next);
 heroActions.append(enter,blank);hero.replaceChildren(heroLine,heroPoster,heroActions);
 let dismissed=false,identity='',homeRender=0,editorRender=0;
 function updateHome(){
  if(E.isBusy())return;
  const key=E.getHistory().entries[0]?.id;
  if(identity!==key){identity=key;dismissed=false;}
  hero.hidden=dismissed||!E.canUseBlank();
  document.body.classList.toggle('st-sampling',!hero.hidden);
  if(!hero.hidden&&!heroPoster.firstChild)drawHome();
 }
 async function drawHome(){
  const token=++homeRender;
  heroName.textContent='版式预览   /   0'+(state.style+1)+'   '+P.styles[state.style];
  try{const canvas=await paint(make(0),980);if(token===homeRender)heroPoster.replaceChildren(canvas);}
  catch{dismissed=true;updateHome();}
 }
 E.subscribeHistory(updateHome);
 E.canvas.on('object:added',()=>{document.body.classList.remove('st-sampling');hero.hidden=true;});
 E.canvas.on('object:removed',()=>queueMicrotask(updateHome));
 for(const id of ['resizeBtn','zoomIn','zoomOut','bgColor','gradientBtn','exportBtn'])$(id)?.addEventListener('click',()=>{dismissed=true;updateHome();});
 document.querySelector('nav').addEventListener('click',()=>{dismissed=true;updateHome();});
 const launch=button('系列海报',()=>open(),'st-launch');
 launch.prepend(ZTH_ICONS.make('Sparkles',16));
 $('commandBtn').before(launch);
 const menu=document.querySelector('.v4-menu');
 menu.append(button('系列海报 · 一稿多尺寸',()=>open()),button('页面总览与演示',()=>overview()));
 const gallery=button('总览',()=>overview(),'st-all');
 gallery.prepend(ZTH_ICONS.make('Grid2X2',15));gallery.title='页面总览与演示';
 document.querySelector('.v4-page-actions').prepend(gallery);
 const wizard=modal('系列海报','posterStudio'),split=el('div','st-split'),preview=el('div','st-preview');
 const controls=el('div','st-controls'),dots=el('div','st-palettes'),choices=el('div','st-choices'),formats=el('div','st-formats');
 const meta=el('div','st-meta'),photo=el('div','st-frame'),caption=el('div','st-caption');
 const variant=button('换个构图',()=>{state.seed=(state.seed+1)%18;render();});
 const sample=button('填入示例文案',()=>{state.copy=P.samples[state.style].slice();fill();render();});
 preview.append(photo,meta);split.append(preview,controls);wizard.append(split);
 caption.append(el('strong','','海报文案'),sample);
 const fields=['主标题','眉题','副标题','时间与地点'].map((label,i)=>{
  const n=el('input');n.maxLength=[32,42,50,64][i];n.setAttribute('aria-label',label);n.placeholder=label;
  n.oninput=()=>{state.copy[i]=n.value;render();};return n;
 });
 const formatCaption=el('div','st-caption'),selectAll=button('全选尺寸',()=>{
  selected=selected.size===P.formats.length?new Set([state.format]):new Set(P.formats.map((_,i)=>i));render();
 });
 formatCaption.append(el('strong','','输出尺寸 · 可多选'),selectAll);
 const paletteName=el('span'),styleCaption=el('div','st-caption');
 styleCaption.append(el('strong','','插画风格'),variant);
 const paletteCaption=el('div','st-caption');paletteCaption.append(el('strong','','主题配色'),paletteName);
 controls.append(caption,...fields,styleCaption,choices,paletteCaption,dots,formatCaption,formats);
 const foot=el('div','st-foot'),submit=button('',generate,'primary'),notice=el('span');
 notice.setAttribute('role','status');foot.append(notice,submit);wizard.append(foot);
 let selected=new Set([0]),timer,creating=false;
 function fill(){fields.forEach((n,i)=>n.value=state.copy[i]);}
 function choose(i,useSample=false){
  state.style=i;state.palette=styleColors[i];state.seed=0;
  if(useSample){state.copy=P.samples[i].slice();fill();}
 }
 P.styles.forEach((style,i)=>{
  const b=button(style,()=>{choose(i);render();});choices.append(b);
  const thumb=P.build(fabric,{style:i,palette:styleColors[i],format:1,copy:['','','','']});
  paint(thumb,160).then(c=>b.prepend(c)).catch(()=>{});
 });
 P.palettes.forEach(([name,...colors],i)=>{
  const btn=button('',()=>{state.palette=i;render();});
  btn.title=name;btn.setAttribute('aria-label',name);
  for(const color of colors){const strip=el('i');strip.style.background=color;btn.append(strip);}
  dots.append(btn);
 });
 P.formats.forEach(([name,w,h],i)=>{
  const b=button(name,()=>{
   if(selected.has(i)){
    if(selected.size===1)return;
    selected.delete(i);if(state.format===i)state.format=selected.values().next().value;
   }else{selected.add(i);state.format=i;}
   render();
  });
  b.append(el('small','',w+' × '+h));formats.append(b);
 });
 function render(){
  const seq=++editorRender;
  for(const [row,active] of [[choices,i=>i===state.style],[dots,i=>i===state.palette],[formats,i=>selected.has(i)]]){
   [...row.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(active(i))));
  }
  selectAll.textContent=selected.size===P.formats.length?'仅留预览尺寸':'全选尺寸';
  paletteName.textContent=P.palettes[state.palette][0];
  meta.replaceChildren();
  for(const i of selected){
   const b=button(P.formats[i][0],()=>{state.format=i;render();});
   b.setAttribute('aria-pressed',String(state.format===i));meta.append(b);
  }
  submit.textContent='生成 '+selected.size+' 页可编辑海报';
  submit.disabled=!state.copy[0].trim()||creating;
  notice.textContent=!state.copy[0].trim()?'请填写主标题':E.canUseBlank()?'应用到空白作品，可撤销':'保留原有内容，按需追加页面';
  clearTimeout(timer);
  timer=setTimeout(async()=>{
   try{
    const image=await paint(make(state.format),1250);
    if(seq===editorRender&&wizard.open)photo.replaceChildren(image);
   }catch(e){notice.textContent='预览失败 · '+e.message;}
  },75);
 }
 async function generate(){
  if(creating||E.isBusy()||!state.copy[0].trim())return;
  creating=true;submit.disabled=true;
  try{
   const batch=[...selected].map(make);
   if(await E.insertSeries(batch)){
    wizard.close();document.body.classList.remove('show-library','show-properties');
    E.toast('已生成 '+batch.length+' 页 · 可在总览中查看');
   }
  }catch(e){notice.textContent=e.message;}
  finally{creating=false;submit.disabled=false;}
 }
 function open(){
  if(E.isBusy()||wizard.open)return;
  fill();wizard.showModal();render();controls.scrollTop=0;
 }
 wizard.onclose=()=>{++editorRender;clearTimeout(timer);if(!hero.hidden)drawHome();};
 const board=modal('页面总览','pageBoard'),grid=el('div','st-board'),boardFooter=el('div','st-foot');
 const count=el('span'),play=button('演示作品  ▷',()=>present(E.getPages().findIndex(p=>p.active)),'primary');
 boardFooter.append(count,play);board.append(grid,boardFooter);
 let revision=0;
 async function overview(){
  if(E.isBusy())return;
  if(!board.open)board.showModal();
  const seq=++revision,pages=E.getPages(),images=[],snapshot=E.getProject().pages.slice();
  grid.replaceChildren();count.textContent=pages.length+' / 30 页';
  for(const p of pages){
   const card=el('article',p.active?'st-current':''),thumb=button('',async()=>{
    try{await E.switchPage(p.index);board.close();}catch(e){count.textContent=e.message;}
   },'st-thumb');thumb.setAttribute('aria-label','打开第 '+(p.index+1)+' 页');
   const label=el('input');label.value=p.name;label.maxLength=80;label.setAttribute('aria-label','第 '+(p.index+1)+' 页名称');
   label.onchange=()=>{E.renamePage(p.index,label.value);label.value=E.getPages()[p.index].name;};
   const tools=el('div','st-card-tools'),move=step=>{if(E.movePage(p.index,p.index+step))overview();};
   const back=button('←',()=>move(-1)),forward=button('→',()=>move(1));
   back.disabled=!p.index;forward.disabled=p.index===pages.length-1;
   back.setAttribute('aria-label','前移一页');forward.setAttribute('aria-label','后移一页');
   tools.append(el('small','',String(p.index+1).padStart(2,'0')+'  ·  '+p.width+' × '+p.height),back,forward);
   card.append(thumb,label,tools);grid.append(card);images.push(thumb);
  }
  for(const [i,page] of snapshot.entries()){
   if(seq!==revision||!board.open)return;
   try{const image=await paint(page,430);if(seq===revision)images[i].replaceChildren(image);}
   catch{images[i].textContent='预览不可用';}
  }
 }
 board.onclose=()=>{++revision;grid.replaceChildren();};
 const projector=modal('演示','studioShow'),screen=el('div','st-screen'),bar=el('div','st-showbar'),number=el('span');
 let slide=0,showSeq=0;
 async function present(index){
  const pages=E.getProject().pages,seq=++showSeq;
  slide=(index+pages.length)%pages.length;
  if(!projector.open)projector.showModal();
  number.textContent=(slide+1)+' / '+pages.length;
  try{const frame=await paint(pages[slide],2100);if(seq===showSeq)screen.replaceChildren(frame);}
  catch{if(seq===showSeq)screen.textContent='此页无法预览';}
 }
 bar.append(button('← 上一页',()=>present(slide-1)),number,button('下一页 →',()=>present(slide+1)));
 projector.append(screen,bar);projector.onclose=()=>{++showSeq;screen.replaceChildren();};
 projector.onkeydown=e=>{if(['ArrowLeft','ArrowRight',' '].includes(e.key)){e.preventDefault();present(slide+(e.key==='ArrowLeft'?-1:1));}};
 let startX;screen.onpointerdown=e=>{startX=e.clientX;screen.setPointerCapture(e.pointerId);};
 screen.onpointerup=e=>{const delta=e.clientX-startX;if(Math.abs(delta)>40)present(slide+(delta<0?1:-1));};
 const bulk=el('div','st-bulk'),bulkInfo=el('div','st-status');
 async function exportAll(kind){
  if(E.isBusy()||bulk.inert)return;
  bulk.inert=true;
  try{
   const doc=E.getProject(),pages=JSON.parse(JSON.stringify(doc.pages));
   const zip=kind==='zip'?new JSZip():null;
   let pdf,total=0;
   for(const [i,page] of pages.entries()){
    bulkInfo.textContent='正在导出 '+(i+1)+' / '+pages.length;
    const surface=await paint(page,Math.max(page.width,page.height));
    if(zip){
     const blob=await new Promise(resolve=>surface.toBlob(resolve,'image/png'));
     if(!blob)throw Error('无法生成图片');
     total+=blob.size;
     if(total>180*1024*1024)throw Error('图片总量过大，请分开导出');
     zip.file(String(i+1).padStart(2,'0')+'.png',await blob.arrayBuffer());
    }else{
     const size=[page.width,page.height],orientation=page.width>page.height?'landscape':'portrait';
     if(!pdf)pdf=new jspdf.jsPDF({orientation,unit:'px',format:size,hotfixes:['px_scaling']});else pdf.addPage(size,orientation);
     pdf.addImage(surface.toDataURL('image/jpeg',.94),'JPEG',0,0,...size);
    }
    surface.width=surface.height=1;
   }
   const blob=zip?await zip.generateAsync({type:'blob'}):pdf.output('blob');
   await E.download(blob,doc.name.replace(/[\\/:*?"<>|]/g,'-')+'-全部页面.'+kind);
   bulkInfo.textContent='';$('exportDialog').close();
  }catch(e){bulkInfo.textContent='导出未完成 · '+e.message;}
  finally{bulk.inert=false;}
 }
 bulk.append(button('全部页面 · PDF',()=>exportAll('pdf')),button('全部 PNG · ZIP',()=>exportAll('zip')));
 $('downloadBtn').after(bulk,bulkInfo);
 window.ZTH_STUDIO={open,overview};
}
start();
})();
