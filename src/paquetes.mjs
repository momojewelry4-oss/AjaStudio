// Las posiciones corresponden al orden de las fichas, primero personas y luego peluditos.
export function distribuir(lineas,d){
 const ms=d.miembros||[],map=[],libres=new Set(ms.map((_,i)=>i)),extras=[];
 function tomar(tipo){for(const i of libres)if(ms[i].tipo===tipo){libres.delete(i);return i}}
 const extra=p=>p.estilo==='Peludito adicional';
 for(const [idx,p] of lineas.entries()){
  const n=Number(p.cantidad),especial=p.linea==='personalizada';
  if(!Number.isInteger(n)||n<1||n>100)continue;
  if(extra(p)){for(let i=0;i<n;i++)extras.push({i:tomar('peludito'),hasta:map.length});continue}
  const pareja=/^parej(?:ita)?s?(?:\s|$)/i.test(p.estilo||'');
  for(let i=0;i<(especial?1:n);i++){
   const tipos=Array.from({length:especial?n:pareja?2:1},()=>p.linea==='mascotas'?'peludito':'persona');
   if(p.linea!=='mascotas'&&(p.conMascota||p.precio_mascotica_cop>0||p.detalles?.precio_mascota_linea_cop>0||p.detalles?.conMascota))tipos.push('peludito');
   const ids=tipos.map(tomar).filter(i=>i!=null);
   map.push({ids,ref:idx+1,para:p.para||p.regalo_para||'',modelo:[p.linea,p.estilo,p.medida_cm,p.figura_llavero,p.base].join('/')})
  }
 }
 for(const {i,hasta} of extras)if(i!=null){
  const p=map.slice(0,hasta||map.length).reverse().find(p=>p.ids.some(k=>ms[k].tipo==='persona')&&!p.ids.some(k=>ms[k].tipo==='peludito'))||map[Math.max(0,hasta-1)];
  if(p)p.ids.push(i);else libres.add(i)
 }
 if(!map.length&&ms.length)map.push({ids:[],ref:1,para:'',modelo:''});
 for(const k of libres)(map.find(p=>!p.ids.length)||map[0]).ids.push(k);
 if(d.omitir)return map.length?map:[{ids:[],ref:1,para:'',modelo:''}];
 const guardados=d.paquetes;
 if(guardados?.length===map.length&&guardados.flatMap(p=>p.ids).length===ms.length)
  return map.map((p,i)=>({...p,...guardados[i]}));
 return map
}
export const nombrePieza=(p,d)=>p.ids.map(i=>d.miembros[i]?.nombre).join(' + ');
export function sobres(ps,d){
 const grupos=new Map();
 if(d.omitir)return [];
 ps.forEach((p,i)=>{
  const miembros=p.ids.map(k=>d.miembros[k].mismo??k).sort((a,b)=>a-b);
  const para=p.para.trim().normalize('NFC').toLocaleLowerCase('es').replace(/\s+/g,' ');
  const clave=JSON.stringify([miembros,p.modelo,para]);
  if(!grupos.has(clave))grupos.set(clave,[]);
  grupos.get(clave).push(i)
 });
 return [...grupos.values()]
}
export function resumenPieza(d,p){
 if(d.omitir)return d;
 const miembros=p.ids.map(i=>{const {mismo,...m}=d.miembros[i];return m});
 const x={...d,miembros,homenaje:miembros.some(m=>m.memoria)};
 delete x.paquetes;
 if(miembros.length===1)x.grupo='';
 if(x.breve)for(const m of miembros)if(m.regaloId&&p.para)x['para'+m.regaloId]=p.para;
 if(x.sorpresa&&p.para)x.para=p.para;
 return x
}
