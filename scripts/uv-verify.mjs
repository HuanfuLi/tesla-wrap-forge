import fs from 'fs'; import path from 'path'; import {createRequire} from 'module'; const require=createRequire(import.meta.url);
const {PNG}=require('pngjs');
const [gl,tp,outp]=process.argv.slice(2); const g=JSON.parse(fs.readFileSync(gl)); const bin=fs.readFileSync(path.join(path.dirname(gl),g.buffers[0].uri));
const CT={5126:[4,'getFloat32'],5123:[2,'getUint16'],5125:[4,'getUint32'],5121:[1,'getUint8']};const W={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const dv=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
function acc(i){const a=g.accessors[i],bv=g.bufferViews[a.bufferView];const [s,f]=CT[a.componentType],n=W[a.type];const st=bv.byteStride||s*n;const off=(bv.byteOffset||0)+(a.byteOffset||0);const o=new Array(a.count);for(let k=0;k<a.count;k++){const r=[];for(let j=0;j<n;j++){let v=dv[f](off+k*st+j*s,true);if(a.normalized)v/= {5123:65535,5121:255}[a.componentType]||1;r.push(v)}o[k]=r}return o}
const t=PNG.sync.read(fs.readFileSync(tp));const Wd=t.width,Ht=t.height;
const groups={};
g.meshes.forEach(m=>m.primitives.forEach(p=>{const mat=g.materials[p.material]?.name||'?';for(const k of Object.keys(p.attributes).filter(k=>k.startsWith('TEXCOORD'))){(groups[mat+'|'+k]??=[]).push([p,k])}}));
const res=[];
for(const [gk,list] of Object.entries(groups)){const cov=new Uint8Array(Wd*Ht);
 for(const [p,k] of list){if(p.indices===undefined)continue;const uv=acc(p.attributes[k]);const idx=acc(p.indices).map(r=>r[0]);
  for(let i=0;i<idx.length;i+=3){const P=[0,1,2].map(j=>[uv[idx[i+j]][0]*Wd,uv[idx[i+j]][1]*Ht]);const xs=P.map(q=>q[0]),ys=P.map(q=>q[1]);
   const x0=Math.max(0,Math.floor(Math.min(...xs))),x1=Math.min(Wd-1,Math.ceil(Math.max(...xs))),y0=Math.max(0,Math.floor(Math.min(...ys))),y1=Math.min(Ht-1,Math.ceil(Math.max(...ys)));
   if((x1-x0)*(y1-y0)>Wd*Ht/4)continue;const e=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const px=x+.5,py=y+.5;const w0=e(P[1],P[2],px,py),w1=e(P[2],P[0],px,py),w2=e(P[0],P[1],px,py);if((w0>=0&&w1>=0&&w2>=0)||(w0<=0&&w1<=0&&w2<=0))cov[y*Wd+x]=1}}}
 let I=0,U=0,A=0;for(let i=0;i<Wd*Ht;i++){const a=t.data[i*4+3]>128,c=cov[i]===1;if(a)A++;if(a&&c)I++;if(a||c)U++}
 res.push({gk,iou:I/U,recall:I/A,cov});}
res.sort((a,b)=>b.iou-a.iou);
for(const r of res.slice(0,3))console.log('   ',r.gk.padEnd(32),'IoU',r.iou.toFixed(3),'recall',r.recall.toFixed(3));
const b=res[0];const o=new PNG({width:Wd,height:Ht});for(let i=0;i<Wd*Ht;i++){const a=t.data[i*4+3]>128;o.data[i*4]=b.cov[i]?255:0;o.data[i*4+1]=a?255:0;o.data[i*4+3]=255}fs.writeFileSync(outp,PNG.sync.write(o));
