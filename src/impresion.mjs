import {preguntas,compartidas} from './ficha.mjs';
import {fondos} from './fondos.mjs';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function fondo(k,x,y,w,h,body,id,rot=false){
 const base=fondos[k].replace(/width="[^"]+" height="[^"]+"/,'width="100%" height="100%"').split('k'+k+'font').join('u'+id+'font');
 return '<g transform="translate('+x+' '+y+')'+(rot?' rotate(-90)':'')+'"><rect width="'+w+'" height="'+h+'" fill="white" stroke="#888" stroke-width=".17"/><svg width="'+w+'" height="'+h+'" viewBox="0 0 '+(k===2?'85 53':'96 128')+'">'+base+body+'</svg></g>';
}
function tx(x,y,s,z=3.5,w=80,center=false){
 return '<text x="'+x+'" y="'+y+'" font-family="Arial,sans-serif" fill="#211f20" font-weight="bold" text-anchor="'+(center?'middle':'start')+'" font-size="'+Math.min(z,w/(Math.max(s.length,1)*.69))+'">'+esc(s)+'</text>';
}
function linea(x,y,w){
 return '<path d="M'+x+' '+y+'h'+w+'" stroke="#888" stroke-width=".22"/>';
}
export function hojas(d){
 const ms=d.miembros||[],n=ms.length,solo=n===1;
 const title=d.omitir?'Guía de cuidado':solo?(d.homenaje?'En memoria de':ms[0].tipo==='persona'?'Personita':'Peludito'):d.grupo==='Familia'||(!d.grupo&&ms.some(m=>m.tipo==='persona'))?'Registro familiar':d.grupo==='Pareja'?'Registro de pareja':d.grupo==='Amistades'?'Registro de amistad':'Registro conjunto';
 let pages=[],id=0;
 const page=body=>pages.push('<svg xmlns="http://www.w3.org/2000/svg" width="215.9mm" height="279.4mm" viewBox="0 0 215.9 279.4">'+body+'</svg>');
 const fld=(x,y,w,label)=>tx(x,y,label,2.85,w)+linea(x,y+6,w);
 const frente=(m,x,y)=>fondo(2,x,y+80,80,80*53/85,
 tx(33,10,m.memoria?'EN MEMORIA':'IDENTIFICACIÓN MINI',3,45)+tx(27,18,m.tipo==='persona'?'Nombre':'Nombre del peludito',2.7)+tx(27,30,'Apodo',2.7)+
 tx(5,39,'Registro n.º',2.45,19)+linea(5,44,19)+tx(27,39,'Estatura (cm)',2.4,20)+linea(27,44,19)+tx(49,39,'Fecha de miniaturización',2.45,30)+linea(49,44,29)+tx(42.5,48.7,m.memoria?'Siempre presente.':'Favor conservar. El titular es demasiado pequeño para hacerlo.',2.55,76,true),id++,true);
 function datos(m,x,y){
  const labels=preguntas(m).slice(2).map(q=>q[4]);
  const c=labels.slice(0,3).concat(m.memoria?['Palabras para ti']:[labels[3]]);
  const content='<rect x="2" y="2" width="81" height="49" rx="3" fill="white" stroke="#222" stroke-width=".4"/>'+tx(6,8,'ajá  /  '+(m.memoria?'En memoria':m.tipo==='peludito'?'Peludito':'Personita'),3.2,43)+tx(54,8,'N.º',2.7)+linea(59,8,19)+c.map((s,i)=>fld(6,13+10*i,73,s)).join('');
  return mini(content,x,y)
 }
 function mini(content,x,y){return '<g transform="translate('+x+' '+(y+80)+') rotate(-90)"><rect width="80" height="'+80*53/85+'" stroke="#888" fill="white" stroke-width=".17"/><g transform="scale('+80/85+')">'+content+'</g></g>'}
 let body=tx(95,98,title,3.1,52)+fondo(1,95,91,75,100,'',id++,true);
 if(n){
  let r=tx(7,26,solo&&!d.homenaje?'Registro civil':title,6,62)+tx(7,32,d.homenaje?'HOMENAJE':'REPÚBLICA DE AJÁ   /   SERIE MINI',2.6);
  if(solo){
   const m=ms[0];
   r+=fld(7,41,40,m.tipo==='persona'?'Nombre':'Nombre del peludito')+fld(51,41,38,'Apodo');
   const labels=preguntas(m).slice(2).map(q=>q[4]);
   labels.forEach((l,i)=>r+=fld(7,51+i*(m.memoria?10:11),82,l));
   if(!m.memoria)r+=fld(7,98,30,'Nació en Ajá el')+fld(40,98,25,'Registro n.º')+fld(68,98,21,'Estatura (cm)');
  }else{
   const labels=compartidas(d).map(t=>t[4]);
   const rows=6-labels.length;
   for(let j=0;j<rows;j++)r+=fld(7,41+11.8*j,82,j===0?'Integrantes':'');
   labels.forEach((l,j)=>r+=fld(7,41+11.8*(j+rows),82,l));
  }
  body+=fondo(0,16,16,75,100,r,id++);
  body+=frente(ms[0],150,101);
  body+=solo?datos(ms[0],150,183):frente(ms[1],150,183);
 }
 page(body);
 const resto=[];
 if(n>1){
  ms.slice(2).forEach(m=>resto.push((x,y)=>frente(m,x,y)));
  ms.forEach(m=>resto.push((x,y)=>datos(m,x,y)));
  ms.filter(m=>m.memoria).forEach(m=>resto.push((x,y)=>mini('<rect x="2" y="2" width="81" height="49" rx="3" fill="white" stroke="#222" stroke-width=".4"/>'+tx(6,9,'En memoria',4)+fld(6,15,73,'Nombre')+fld(6,27,73,'Lugar favorito')+fld(6,39,73,'Lo que más le gustaba'),x,y)));
  const capacidad=2*(6-compartidas(d).length);
  for(let i=capacidad;i<n;i+=6)resto.push((x,y)=>mini('<rect x="2" y="2" width="81" height="49" rx="3" fill="white" stroke="#222" stroke-width=".4"/>'+tx(6,10,'Más integrantes',4)+fld(6,17,73,'Nombres')+linea(6,34,73)+linea(6,45,73),x,y));
 }
 for(let j=0;j<resto.length;j+=9)page(tx(16,18.7,'Identificaciones y datos',3)+resto.slice(j,j+9).map((f,i)=>f(16+55*(i%3),21+81*Math.floor(i/3))).join(''));
 return pages;
}
export function imprimir(root,d,r,editable,marcar){
 const panel=document.createElement('details');
 panel.innerHTML='<summary>Vista privada de impresión</summary><p>Carta al 100 %. Las líneas quedan libres para escribir a mano.</p><button id="print">Imprimir en blanco o guardar PDF</button>'+(editable&&!r.impresa?'<button id="done">Marcar como impresa</button>':'')+'<section>'+hojas(d).join('')+'</section>';
 root.append(panel);
 if(panel.querySelector('#done'))panel.querySelector('#done').onclick=marcar;
 panel.querySelector('#print').onclick=()=>{
  const f=document.createElement('iframe');f.style.cssText='position:fixed;width:1px;height:1px;bottom:0;right:0;border:0';
  f.onload=()=>{f.contentWindow.focus();f.contentWindow.print();setTimeout(()=>f.remove(),120000)};
  f.srcdoc='<!doctype html><meta charset="utf-8"><title>Ajá</title><style>@page{size:letter;margin:0}html,body{margin:0;padding:0}body>svg{display:block;break-after:page}body>svg:last-child{break-after:auto}</style>'+hojas(d).join('');document.body.append(f)
 };
}
