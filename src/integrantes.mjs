import {preguntas,compartidas} from './ficha.mjs';
export function preparar(items=[]){
 const miembros=[];
 let pareja=false;
 for(const [idx,item] of (items||[]).entries()){
  const meta=typeof item.regalo==="boolean"?{ref:idx+1,...(item.regalo?{regaloId:idx+1}:{})}:{};
  const n=Number(item.cantidad);
  if(!Number.isSafeInteger(n)||n<1||!['personas','personalizada','mascotas'].includes(item.linea))return null;
  const duo=item.linea!=='mascotas'&&/^parej(?:ita)?s?(?:\s|$)/i.test(String(item.estilo||'').trim());
  pareja ||= duo;
  const extra=item.linea!=='mascotas'&&item.conMascota===true;
  if(miembros.length+n*((duo?2:1)+Number(extra))>60)return null;
  for(let i=0;i<n;i++){
   miembros.push({...meta,tipo:item.linea==='mascotas'?'peludito':'persona',memoria:false});
   if(duo)miembros.push({...meta,tipo:'persona',memoria:false});
   if(extra)miembros.push({...meta,tipo:'peludito',memoria:false});
  }
 }
 if(!miembros.length)return null;
 const p=miembros.filter(m=>m.tipo==='persona').length;
 miembros.sort((a,b)=>Number(a.tipo==='peludito')-Number(b.tipo==='peludito'));
 return {miembros,homenaje:false,grupo:p<2?'':pareja&&miembros.length===2?'Pareja':p<miembros.length?'Familia':'Grupo'};
}
export function titulo(ms,i){
 const tipo=ms[i].tipo;
 return (tipo==='persona'?'Persona':'Peludito')+' '+ms.slice(0,i+1).filter(m=>m.tipo===tipo).length;
}
export function mensaje(d,rotulo=titulo){
 const bloque=(nombre,qs)=>'*'+nombre+'*\n'+qs.map(([,l,,ej],i)=>(i+1)+'. '+l+'\nEj. '+ej).join('\n');
 const partes=d.miembros.flatMap((m,i)=>m.mismo!=null?[]:bloque(rotulo(d.miembros,i)+(m.memoria?' · En su memoria':''),preguntas(m,d.sorpresa||d.breve).slice(rotulo===titulo?0:1)));
 const comunes=compartidas(d);
 if(comunes.length)partes.push(bloque('Para compartir',comunes));
 if(d.breve&&!comunes.length)return '¿Me confirmas que estos nombres están bien escritos para las tarjetas? 🧡\n'+partes.join('\n');
 return '¡Hola! 🧡 Para personalizar tus tarjeticas, ¿me ayudas con estas preguntas? Puedes responder en orden y con frases corticas.\n\n'+partes.join('\n\n');
}

export function resumen(ms){
 const p=ms.filter(m=>m.tipo==='persona').length,a=ms.length-p;
 return [p?p+(p===1?' personita':' personitas'):'',a?a+(a===1?' peludito':' peluditos'):''].filter(Boolean).join(' + ');
}
export function ajustarMixto(d,n){
 const personas=d.miembros.filter(m=>m.tipo==='persona'),pets=d.miembros.filter(m=>m.tipo==='peludito');
 if(personas.length>n||pets.length>1)return false;
 while(personas.length<n)personas.push({tipo:'persona',memoria:false});
 if(!pets.length)pets.push({tipo:'peludito',memoria:false});
 d.miembros=[...personas,...pets];d.grupo=n>1?'Familia':'';
 return true;
}
