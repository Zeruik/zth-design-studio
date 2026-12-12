'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const F=require('fabric/node');
const P=require('../app/poster-engine.js');
const {validateProject}=require('../app/algorithms.js');
F.FabricObject.customProperties=['name','role'];
const check=page=>validateProject({format:'zthpmsj',schema:1,pages:[page]});

test('every series composition reopens with editable text inside the output bounds',async()=>{
 assert.equal(P.styles.length,4);
 assert.equal(new Set(P.formats.map(([,w,h])=>w+'x'+h)).size,6);
 for(let style=0;style<P.styles.length;style++){
  for(let format=0;format<P.formats.length;format++){
   const copy=P.samples[style].slice();
   copy[0]+=' · Design Studio 创意生活节 2026';
   const page=P.build(F,{style,format,palette:format,copy,seed:2});
   check(page);
   const objects=await F.util.enlivenObjects(page.canvas.objects);
   assert.ok(objects.some(o=>o instanceof F.Group&&o.size()>1));
   const texts=objects.filter(o=>o instanceof F.Textbox);
   assert.equal(texts.find(o=>o.role==='title').text,copy[0]);
   assert.equal(texts.length,4);
   for(const t of texts){
    const box=t.getBoundingRect();
    assert.ok(box.left>=0&&box.top>=0&&box.left+box.width<=page.width+1&&box.top+box.height<=page.height+1,page.name);
   }
   objects.forEach(o=>o.dispose());
  }
 }
});

test('only the built-in fit-content group layout is allowed in saved series',()=>{
 const page=P.build(F);
 const group=page.canvas.objects.find(o=>o.type.toLowerCase()==='group');
 check(page);
 group.layoutManager.strategy='unknown';
 assert.throws(()=>check(page),/组合布局/);
 group.layoutManager.strategy='fit-content';
 group.layoutManager.extra=true;
 assert.throws(()=>check(page),/组合布局/);
});
