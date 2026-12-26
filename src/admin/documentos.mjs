import {sobres,resumenPieza} from '../paquetes.mjs';
import {preguntas,compartidas} from '../ficha.mjs';
import {cantidad} from '../volumen.mjs';
import {arte,fuentes} from './arte.mjs';
export function piezas(items){return items.reduce((s,p)=>s+cantidad(p),0)}
export function tarjetas(job){
 const d=job.registro?.ficha, items=[{tipo:'Guía'}];
 if(d&&!d.omitir){
  const principales=d.miembros.filter(m=>m.mismo==null);
  const nombres=principales.map(m=>m.nombre+(m.memoria?' ✧':''));
  const grupo=principales.length>1;
  const titulo=d.breve?(d.homenaje?'En memoria':grupo&&d.grupo==='Familia'?'Registro familiar':'Registro mini'):d.sorpresa?(d.homenaje?'Constancia de memoria':'Acta de regalo'):d.homenaje?'En memoria':grupo?(d.grupo==='Familia'||!d.grupo&&d.miembros.some(m=>m.tipo==='persona')?'Registro familiar':'Registro de '+(d.grupo||'peluditos').toLowerCase()):'Registro civil';
  const filas=[];
  for(let i=0;i<nombres.length;i+=2)filas.push([i?'':grupo?'Integrantes':'Figura de',nombres.slice(i,i+2).join('  ·  ')]);
  if(!grupo&&!d.sorpresa&&!d.breve)filas.push(...preguntas(d.miembros[0]).slice(1).map(([k,,,,l])=>[l,d.miembros[0][k]]));
  for(const [k,,,,l] of (d.breve?[]:compartidas(d))){
   let v=d[k]||'';if(!v)continue;while(v.length>38){let n=v.lastIndexOf(' ',38);if(n<16)n=36;filas.push([l,v.slice(0,n)]);v=v.slice(n).trim()}filas.push([k==='mensaje'&&d[k]!==v?'':l,v])
  }
  if(d.breve){
   const ids=new Set(d.miembros.map(m=>m.regaloId).filter(Boolean));
   if(ids.size===1&&d.miembros.every(m=>m.regaloId))filas.length=0;
   for(const r of ids){
    const partes=d.miembros.flatMap((m,i)=>m.regaloId===r&&d.miembros.findIndex((a,k)=>a.regaloId===r&&(a.mismo??k)===(m.mismo??i))===i?[m.nombre]:[]);
    const datos=[];
    for(let i=0;i<partes.length;i+=2)datos.push([i?'':'Figura de',partes.slice(i,i+2).join(' · ')]);
    for(const [k,,,,l] of compartidas({...d,miembros:[{regaloId:r}]})){
     let v=d[k];
     while(v.length>38){let n=v.lastIndexOf(' ',38);if(n<16)n=36;datos.push([l,v.slice(0,n)]);v=v.slice(n).trim()}
     datos.push([d[k]===v?l:'',v])
    }
    while(datos.length)items.push({tipo:d.homenaje?'Constancia de memoria':'Acta de regalo',grande:true,filas:datos.splice(0,8)})
   }
  }
  while(filas.length)items.push({tipo:titulo,grande:true,filas:filas.splice(0,8)});
  d.miembros.forEach((m,i)=>{
   items.push({tipo:'Identificación',i,m});
   if(grupo&&!d.sorpresa&&!d.breve)items.push({tipo:'Ficha',i,m,filas:preguntas(m).slice(2).map(([k,,,,l])=>[l,m[k]])})
  });
  items.push({tipo:'Sobre'})
 }
 job.fotos.forEach((foto,i)=>{if(foto.img)items.push({tipo:'Foto',i,foto})});
 return items.map((t,i)=>({...t,key:String(i),label:t.tipo+' '+(t.m?t.m.nombre+' · '+(t.i+1):t.foto?t.i+1:'')}));
}
export function paginas(job,bond){
 const ts=tarjetas(job).filter(t=>job.solo==null||job.solo===''||job.solo===t.key);
 if(bond)return ts.filter(t=>t.tipo==='Sobre').map(t=>[[t,42,61,132,164]]);
 const guias=ts.filter(t=>t.tipo==='Guía'),regs=ts.filter(t=>t.grande),fotos=ts.filter(t=>t.foto),ids=ts.filter(t=>t.m);
 const pags=[];
 while(guias.length||regs.length||fotos.length||ids.length){
  const pagina=[];pags.push(pagina);
  function pon(arr,x,y,w,h){if(arr.length)pagina.push([arr.shift(),x,y,w,h])}
  if(guias.length||regs.length){
   pon(regs,16,21,75,100);pon(guias,99,21,100,75);
   pon(fotos,16,126,84.2,112.2);
   for(let i=0;i<3;i++)pon(ids,108,100+i*54,80,49.88);
   if(!pagina.some(([t])=>t.foto))for(let i=0;i<2;i++)pon(ids,16,128+55*i,80,49.88)
  }else for(let x of [16,113]){
   if(fotos.length)for(let y of [22,143])pon(fotos,x,y,84.2,112.2);
   else for(let y of [22,83,144,205])pon(ids,x,y,80,49.88)
  }
 }
 return pags
}
export function foto(ctx,f,w,h){
 const a=f.img,ratio=Math.max(w/a.width,h/a.height)*f.zoom,W=a.width*ratio,H=a.height*ratio;
 ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
 if(f.gris)ctx.filter='grayscale(100%)';
 ctx.drawImage(a,(w-W)*(1+f.x)/2,(h-H)*(1+f.y)/2,W,H);ctx.restore()
}
let recursos;
async function cargar(){
 if(!recursos)recursos=Promise.all([...arte.map(async url=>{const img=new Image();img.src=url;await img.decode();return img}),...Object.entries(fuentes).map(async ([n,url])=>document.fonts.add(await new FontFace(n,'url('+url+')').load()))]);
 return recursos
}
async function hoja(job,partes,bond,num,total){
 const imgs=await cargar(),c=document.createElement('canvas');c.width=2591;c.height=3353;
 const g=c.getContext('2d');g.scale(c.width/215.9,c.height/279.4);g.fillStyle='white';g.fillRect(0,0,216,280);
 const d=job.registro?.ficha,reg=String(job.registro?.registro_num||job.ref).padStart(5,'0');
 function txt(t,x,y,z=2.6,max=68,font='Datos',color='#222',align='left'){
  g.fillStyle=color;g.font=z+'px '+font;g.textAlign=align;g.fillText(String(t),x,y,max)
 }
 function linea(x,y,w){g.strokeStyle='#969696';g.lineWidth=.15;g.beginPath();g.moveTo(x,y);g.lineTo(x+w,y);g.stroke()}
 txt('AJÁ   /   '+job.ref,16,17,3,114);
 txt(num+' / '+total,199,17,2.8,60,'Datos','#222','right');

 for(const [t,x,y,w,h] of partes){
  g.save();g.translate(x,y);
  if(t.tipo==='Sobre'){
   g.drawImage(imgs[d.homenaje?2:d.miembros.length>1?1:0],0,0,w,h);
   txt(job.para,70,84,6,72,'Mano','#222','center')
  }else if(t.tipo==='Guía')g.drawImage(imgs[3],0,0,w,h);
  else if(t.foto){foto(g,t.foto,w,h);g.strokeStyle='#999';g.lineWidth=.17;g.strokeRect(0,0,w,h);txt(job.ref,0,h+3,2.2,w)}
  else{
   const m=t.m, id=reg+(m?'-'+String(t.i+1).padStart(2,'0'):'');
   g.lineWidth=.2;g.strokeStyle='#999';g.strokeRect(0,0,w,h);
   g.lineWidth=.32;g.strokeStyle='#222';g.beginPath();g.roundRect(1.6,1.6,w-3.2,h-3.2,2.5);g.stroke();
   txt('ajá',4.5,8,6.5,14,'Titulo');txt('S T U D I O',15,7.8,1.75,11);
   txt('MINISTERIO DE LAS COSAS PEQUEÑAS',w-4,7,1.9,w-32,'Datos','#222','right');linea(4,10,w-8);
   if(t.grande){
    txt(t.tipo,4.5,18,6.1,66,'Titulo');txt('REPÚBLICA DE AJÁ    /    N.º '+id,4.5,22,2.1,65);
    t.filas.forEach(([k,v],i)=>{const y=26+i*Math.min(12,60/t.filas.length);txt(k,4.5,y,2.2);txt(v,5,y+4.4,4.6,65,'Mano');linea(4.5,y+5.1,66)});
    txt('Fecha de miniaturización    /    '+job.fecha,4.5,90,2.5,65);
    txt(d.homenaje?'Un lugar para guardar lo que vivimos juntos.':'Asuntos de suma pequeñez',37.5,96,4.5,65,'Mano','#222','center')
   }else{
    txt((t.tipo==='Ficha'?'Ficha':'Identificación')+' · '+(m.memoria?'En memoria':m.tipo==='persona'?'Personita':'Peludito'),4,15,3.9,46,'Titulo');txt('N.º '+id,76,15,2.3,24,'Datos','#222','right');
    if(t.filas)t.filas.forEach(([k,v],i)=>{const y=20+i*(26/t.filas.length);txt(k,4,y,2.2,25);txt(v,30,y,3.9,46,'Mano');linea(4,y+1,72)});
    else{
     const filas=d.breve?(m.regaloId?[['Figura de',m.nombre],['De parte de',d['de'+m.regaloId]],['Para',d['para'+m.regaloId]]]:[['Nombre',m.nombre],['Figura',m.tipo==='persona'?'Personita':'Peludito'],['Miniaturización',job.fecha]]):d.sorpresa?[['Figura de',m.nombre],['De parte de',d.de],['Para',d.para]]:[['Nombre',m.nombre],['Apodo',m.apodo],['Miniaturización',job.fecha]];
     filas.forEach(([k,v],i)=>{txt(k,4,22+i*8,2.5,21);txt(v,26,22+i*8,5.1,49,'Mano');linea(4,23+i*8,72)});
     txt(m.memoria?'Siempre en nuestra memoria':'Los tuyos, en mini.',4,45,3,43,'Titulo');txt(job.cm[t.i]?'Estatura   '+job.cm[t.i]+' cm':'Estatura   ______ cm',76,45,2.6,27,'Datos','#222','right')
    }
   }
  }
  g.restore()
 }
 const jpg=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.96));c.width=0;if(!jpg)throw Error('No se pudo preparar la hoja.');return jpg
}
export async function pdf(jobs,bond){
 const pages=jobs.flatMap(j=>j.partes?dividir(j,bond):[j]).flatMap(job=>{const arr=paginas(job,bond);return arr.map((p,i)=>()=>hoja(job,p,bond,i+1,arr.length))});
 return escribir(pages)
}
export function dividir(j,bond){
 const d=j.registro.ficha,parts=j.partes;
 const grupos=bond?sobres(parts,d):parts.map((_,i)=>[i]);
 return grupos.flatMap(indices=>{
  if(j.pieza!=null&&j.pieza!==''&&!indices.includes(Number(j.pieza)))return [];
  const i=indices[0],p=parts[i],ficha=resumenPieza(d,p);
  const codigo=indices.map(n=>n+1).join(',')+'/'+parts.length;
  const foto=p.gris?.img?{...p.gris,gris:true}:null;
  const job={...j,para:p.para,cliente:'',ref:j.ref+'   /   '+codigo,registro:{...j.registro,ficha},cm:p.ids.map(k=>j.cm[k]),fotos:foto?[foto]:[],solo:''};
  const key=j.reimprimir;
  if(key&&j.pieza!==''){
   const t=tarjetas(job).find(t=>t.key===key);
   if(!t||bond!==(t.tipo==='Sobre'))return [];
   job.solo=key
  }
  return [job]
 })
}
export function lotes(fotos){
 const hojas=[];
 fotos.forEach((item,i)=>{
  const n=i%18;
  if(!n)hojas.push([]);
  hojas.at(-1).push({item,x:20.7+n%3*61,y:15.3+Math.floor(n/3)*41.6})
 });
 return hojas
}
async function hojaColor(lista){
 const c=document.createElement('canvas');c.width=2591;c.height=3353;
 const g=c.getContext('2d');g.scale(c.width/215.9,c.height/279.4);g.fillStyle='white';g.fillRect(0,0,216,280);
 for(const {item,x,y} of lista){
  g.save();g.translate(x+52.5,y);g.rotate(Math.PI/2);
  foto(g,{...item.color,gris:false},36.7,52.5);g.restore();
  g.strokeStyle='#aaa';g.lineWidth=.1;g.strokeRect(x,y,52.5,36.7);
  g.fillStyle='#282828';g.font='2.5px Arial, sans-serif';g.fillText(item.codigo,x,y+39.65,52.5)
 }
 const jpg=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.97));c.width=0;
 if(!jpg)throw Error('No se pudo generar el PDF a color.');return jpg
}
export function pdfColor(lista){return escribir(lotes(lista).map(h=>()=>hojaColor(h)))}

async function escribir(pages){
 if(!pages.length)throw Error('No hay piezas seleccionadas para este material.');
 const blobs=[],offset=[0];let pos=0;
 function put(x){const b=typeof x==='string'?new Blob([x]):x;blobs.push(b);pos+=b.size}
 function obj(n,body,b){offset[n]=pos;put(n+' 0 obj\n'+body);if(b){put('\nstream\n');put(b);put('\nendstream')}put('\nendobj\n')}
 put('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let i=0;i<pages.length;i++){
  const n=3+i*3,b=await pages[i](),cmd=new Blob(['q 612 0 0 792 0 0 cm /Im Do Q']);
  obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>');
  obj(n+1,'<< /Type /XObject /Subtype /Image /Width 2591 /Height 3353 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+b.size+' >>',b);
  obj(n+2,'<< /Length '+cmd.size+' >>',cmd)
 }
 const ref=pos;put('xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+ref+'\n%%EOF\n');
 return new Blob(blobs,{type:'application/pdf'})
}
