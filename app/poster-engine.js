// All compositions use native, editable Fabric objects. Coordinates are in output pixels.
(function (root) {
'use strict';
const formats = [
 ['竖版海报',1080,1440],['方形动态',1080,1080],['横版封面',1920,1080],
 ['手机全屏',1080,1920],['A4 印刷',2480,3508],['社交封面',1200,630]
];
const palettes = [
 ['星际蓝','#10215b','#fffbe9','#75edee','#a89bff','#ff715a'],
 ['落日橙','#ff572d','#241633','#fff3b9','#fdbaac','#373ba5'],
 ['青瓷','#e5f0df','#173c39','#158477','#8ec8af','#ff663e'],
 ['墨与金','#17181b','#f9edc9','#e9b94e','#ede4ca','#f66a3f'],
 ['薄荷紫','#e6deff','#281555','#6944ec','#ff735a','#00957d'],
 ['野莓','#57163c','#ffefca','#ff856f','#ffbedc','#c1e875']
];
const styles=['星轨','山海','花序','折光'];
const samples=[
 ['星际回声','SONIC  ORBIT','沉浸式声音艺术展','08.16 — 09.12   /   未来艺术中心'],
 ['山野之间','INTO  THE  WILD','山地影像与自然手记','10.01 — 10.07   /   山海美术馆'],
 ['花开有时','IN  BLOOM','春日植物与生活市集','04.18 — 04.20   /   城市植物园'],
 ['造物现场','OPEN  STUDIO','青年创意设计周','11.08 — 11.16   /   创意工场']
];
function build(F,{style=0,palette=0,format=0,copy=samples[style],seed=0}={}){
 const [label,w,h]=formats[format], [,bg,ink,a,b,c]=palettes[palette];
 const wide=w>h, square=w===h, u=Math.min(w,h),m=u*.066;
 const objects=[],base={originX:'left',originY:'top',strokeWidth:0};
 const add=(o,name)=>{o.name=name;objects.push(o);return o;};
 const rect=(x,y,width,height,fill,name)=>add(new F.Rect({...base,left:x,top:y,width,height,fill}),name);
 function type(text,x,y,width,maxHeight,maxSize,opts={}){
  if(!text.trim())return;
  const t=new F.Textbox(text.trim(),{...base,left:x,top:y,width,fontFamily:'ZTH Sans',fontSize:maxSize,fill:ink,
   splitByGrapheme:true,lineHeight:1.04, ...opts});
  // Use the same shaping and wrapping as the editor, including mixed CJK/Latin.
  for(let n=0;n<20&&(t.height>maxHeight||t.width>width+1);n++){
   t.set({fontSize:t.fontSize*.9,width});t.initDimensions();
  }
  add(t,opts.name||text.slice(0,15));
 }
 const cx=wide?w*.72:w*.5, cy=wide?h*.5:h*.537;
 const d=wide?Math.min(h*.84,w*.44):Math.min(w*.868,h*.486),r=d/2;
 const art=[],center={originX:'center',originY:'center',strokeWidth:0};
 function circle(x,y,size,color){art.push(new F.Circle({...center,left:x,top:y,radius:size,fill:color}));}
 function poly(points,fill){art.push(new F.Polygon(points.map(([x,y])=>({x,y})),{...base,fill}));}
 const turn=seed*Math.PI/9,pi=Math.PI;
 if(style===0){
  for(let i=0;i<42;i++){
   const t=i/41;
   art.push(new F.Ellipse({...center,left:cx+Math.cos(t*2*pi+turn)*r*.13,top:cy+Math.sin(t*2*pi+turn)*r*.12,
    rx:r*.85,ry:r*(.23+.23*Math.sin(t*pi)),angle:t*169+seed*13,fill:'',stroke:i<15?a:i<29?b:c,strokeWidth:d*.0042}));
  }
  circle(cx,cy,.089*d,ink);circle(cx+r*.73,cy-r*.67,.038*d,c);
  for(let i=0;i<4;i++){
   const x=cx+[-.84,.83,-.7,.35][i]*r,y=cy+[-.54,.61,.78,-.91][i]*r,k=d*(i===0?.055:.026);
   poly([[x,y-k],[x+k*.19,y-k*.18],[x+k,y],[x+k*.19,y+k*.18],[x,y+k],[x-k*.19,y+k*.18],[x-k,y],[x-k*.19,y-k*.18]],ink);
  }
 }else if(style===1){
  circle(cx+r*.28,cy-r*.29,r*.61,c);
  for(let j=0;j<5;j++){
   const pts=[];
   for(let i=0;i<=96;i++){
    const t=i/96,phase=turn+j*.85;
    const y=-.23+j*.24+.17*Math.sin(t*7+phase)+.095*Math.sin(t*14+phase)+.027*Math.cos(t*39+phase);
    pts.push([cx+(2*t-1)*r,cy+y*r]);
   }
   poly([...pts,[cx+r,cy+r],[cx-r,cy+r]],[b,a,ink,b,ink][j]);
  }
  for(let i=0;i<5;i++){
   const x=cx-r*(.82-i*.14),y=cy-r*(.58+.12*Math.sin(i+turn)),k=r*.055;
   poly([[x-k,y-k*.3],[x,y],[x+k,y-k*.6],[x,y+k*.3]],ink);
  }
 }else if(style===2){
  for(let j=0;j<2;j++)for(let i=0;i<14;i++){
   const phi=2*pi*(i+j*.5)/14+turn,k=j?.24:.54;
   art.push(new F.Ellipse({...center,left:cx+Math.cos(phi)*r*k,top:cy+Math.sin(phi)*r*k,
    rx:r*(j?.24:.45),ry:r*(j?.104:.18),angle:phi*180/pi,fill:j?ink:(i%2?a:b)}));
  }
  circle(cx,cy,.21*r,c);circle(cx,cy,.072*r,bg);
 }else{
  for(let i=0;i<7;i++)for(let j=0;j<7;j++){
   const k=d/7,x=cx-r+i*k,y=cy-r+j*k;
   if((i+j+seed)%4===0)continue;
   const colors=[a,b,c,ink],v=(i*3+j+seed)%4;
   poly([[x,y],[x+k,y],[x+k,y+k]],colors[v]);
   poly([[x,y],[x,y+k],[x+k,y+k]],colors[(v+1+i%2)%4]);
  }
 }
 const group=add(new F.Group(art,{...base,objectCaching:true}),styles[style]+' · 插画');
 group.setCoords();
 const tw=wide?w*.39:w-2*m;
 const heading=wide?.245:square?.108:.097;
 type(copy[0],m,h*heading,tw,h*(wide?.28:.145),u*(wide?.137:.151),
  {fontWeight:900,name:'主标题',role:'title',charSpacing:8});
 type(copy[1],m,m*.75,tw*.8,u*.052,u*.029,{fontFamily:'Roboto Mono',fontWeight:600,charSpacing:135,name:'眉题'});
 const markX=wide?w*.41:w-m-u*.08;
 for(let j=0;j<3;j++)rect(markX+j*u*.026,m*.8,u*.015,u*.03,[a,b,c][j],'色标');
 type(copy[2],m,h*(wide?.60:.815),tw,h*.065,u*.045,{fontWeight:700,name:'副标题',role:'body'});
 rect(m,h*.904,tw,Math.max(1,u*.0024),ink,'分隔线');
 type(copy[3],m,h*.923,tw,h*.055,u*.028,{fontWeight:500,name:'时间与地点',role:'body'});
 return {width:w,height:h,name:label+' · '+styles[style],canvas:{background:bg,objects:objects.map(o=>o.toObject())}};
}
const api={formats,palettes,styles,samples,build};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ZTH_POSTERS=api;
})(globalThis);
