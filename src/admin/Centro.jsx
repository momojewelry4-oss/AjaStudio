import {useEffect,useState,useRef} from 'react';
import {seguimiento} from '../cliente/api';
import {supabase} from './cliente';
import {piezas,tarjetas,foto,pdf} from './documentos.mjs';
const vacia=()=>({zoom:1,x:0,y:0,gris:false,img:null,id:crypto.randomUUID()});
function Foto({f,index,cambiar,quitar}){
 const ref=useRef();
 useEffect(()=>{if(f.img){const ctx=ref.current.getContext('2d');ctx.clearRect(0,0,421,561);foto(ctx,f,421,561)}},[f]);
 async function leer(e){
  const file=e.target.files[0];if(!file)return;
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();cambiar({img,zoom:1,x:0,y:0})}
  catch{alert('No pudimos leer esa imagen. Prueba con JPG o PNG.')}finally{URL.revokeObjectURL(url)}
 }
 return <article><strong>Foto {index+1}</strong><input type="file" accept="image/jpeg,image/webp,image/png" onChange={leer}/>
 {f.img&&<><canvas width="421" height="561" style={{width:168.4}} ref={ref}/>
 {['zoom','x','y'].map((k,i)=><label key={k}>{['Ampliar','Horizontal','Vertical'][i]}<input type="range" min={i?-1:1} max={i?1:4} step=".01" value={f[k]} onChange={e=>cambiar({[k]:+e.target.value})}/></label>)}
 <label><input type="checkbox" checked={f.gris} onChange={e=>cambiar({gris:e.target.checked})}/> Escala de grises</label></>}
 <button onClick={quitar}>Quitar foto</button></article>
}
async function obtener(id,extra={}){
 const jwt=(await supabase.auth.getSession()).data.session?.access_token;
 if(!jwt)throw Error('Inicia sesión de nuevo en el taller.');
 return (await seguimiento('papeleria_taller',{pedido_id:id,...extra},jwt)).registro
}
export default function Centro({pedidos,cliente,productos,abrir,inicial}){
 const [jobs,set]=useState([]),[busca,buscar]=useState(''),[msg,aviso]=useState(''),[busy,ocupado]=useState(false),[doc,ver]=useState(null);
 useEffect(()=>()=>{if(doc)URL.revokeObjectURL(doc.url)},[doc]);
 function cambiar(id,datos){ver(null);aviso('');set(all=>all.map(j=>j.id===id?{...j,...datos}:j))}
 async function accion(fn){
  ocupado(true);ver(null);aviso('');
  try{await fn()}catch(e){aviso(e.message||'Revisa la conexión y vuelve a intentar.')}finally{ocupado(false)}
 }
 function agregar(p){return accion(async()=>{
  const registro=await obtener(p.id),d=registro?.ficha,ps=productos(p).slice().sort((a,b)=>a.posicion-b.posicion);
  const n=piezas(ps),cm=ps.length===1&&!ps[0].precio_mascotica_cop&&ps[0].linea!=='personalizada'?ps[0].medida_cm:'';
  const job={id:p.id,ref:p.referencia,cliente:cliente(p),registro,solo:'',para:d?.para||(d?.breve&&d.miembros.every(m=>m.regaloId===d.miembros[0].regaloId)&&d.miembros[0].regaloId?d['para'+d.miembros[0].regaloId]:''),fecha:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Bogota'}),cm:(d?.miembros||[]).map(()=>cm||''),fotos:Array.from({length:n||1},vacia)};
  set(all=>all.some(j=>j.id===p.id)?all.map(j=>j.id===p.id?{...job,fotos:j.fotos,fecha:j.fecha}:j):[...all,job])
 })}
 useEffect(()=>{const p=pedidos.find(p=>p.id===inicial);if(p)agregar(p)},[inicial]);
 function generar(bond){accion(async()=>{
  for(const j of jobs){
   const r=await obtener(j.id);
   if(r?.version!==j.registro?.version)throw Error('Actualiza las respuestas de '+j.ref+' antes de imprimir.');
   if(!r)throw Error(j.ref+' aún no tiene respuestas. Abre el pedido para completarlas o elegir continuar sin tarjetas.');
  }
  const blob=await pdf(jobs,bond);ver({url:URL.createObjectURL(blob),name:'Aja-'+(bond?'sobres':'tarjetas')+'-'+(jobs.length===1?jobs[0].ref:'lote')+'.pdf'})
 })}
 return <section className="aja-centro"><style>{'.aja-centro{color:#39382e}.aja-centro fieldset{min-width:0;border:none;padding:0}.aja-centro section,.aja-centro article{padding:16px;background:#fffdf7;border:1px solid #daceba;border-radius:18px;margin:12px 0}.aja-centro article{display:inline-grid;vertical-align:top;margin:6px;max-width:100%;gap:8px}.aja-centro input,.aja-centro select,.aja-centro button,.aja-centro a{max-width:100%;border-radius:13px;background:white;color:#703942;padding:9px;border:1px solid #daceba;margin:4px;cursor:pointer}.aja-centro button.main,.aja-centro a{background:#703942;color:white;display:inline-block}.aja-centro label{display:block}.aja-centro input[type=checkbox]{width:auto}'}</style>
 <h2>Centro de impresión</h2><p>Carta · una cara · escala 100 %. Cada pedido empieza en otra hoja. Descarga los PDF antes de salir. Las fotos, el encuadre y las medidas que ajustes aquí solo duran mientras estés en esta pantalla.</p>
 <fieldset disabled={busy}><input placeholder="Código o nombre" value={busca} onChange={e=>buscar(e.target.value)}/>
 <select value="" onChange={e=>{const p=pedidos.find(p=>p.id===e.target.value);if(p)agregar(p)}}><option value="">Añadir pedido al lote…</option>{pedidos.filter(p=>!jobs.some(j=>j.id===p.id)&&(p.referencia+' '+cliente(p)).toLowerCase().includes(busca.toLowerCase())).map(p=><option key={p.id} value={p.id}>{p.referencia} · {cliente(p)}</option>)}</select>
 {jobs.map(j=>{
 const patch=a=>cambiar(j.id,a),d=j.registro?.ficha;
 return <section key={j.id}><h3>{j.ref} · {j.cliente}</h3>
 <button onClick={()=>abrir(j.id)}>Abrir y editar pedido</button><button onClick={()=>agregar(pedidos.find(p=>p.id===j.id))}>Actualizar respuestas</button>
 <button onClick={()=>{set(jobs.filter(x=>x!==j));ver(null)}}>Quitar del lote</button>
 {!d?<p>Faltan las respuestas. Abre el pedido, guarda la papelería y pulsa Actualizar respuestas.</p>:<>
 {!d.omitir?<><label>Para el sobre<input value={j.para} maxLength={45} onChange={e=>patch({para:e.target.value})}/></label>
 <label>Fecha de miniaturización<input type="date" value={j.fecha} onChange={e=>patch({fecha:e.target.value})}/></label>
 <p>Verifica la altura de cada mini. Deja en blanco para anotarla a mano.</p>
 {d.miembros.map((m,i)=><label key={i}>{m.nombre} · cm <input type="number" min=".1" max="999" step=".1" value={j.cm[i]} onChange={e=>patch({cm:j.cm.map((v,k)=>k===i?e.target.value:v)})}/></label>)}</>:<p>Sin personalización · guía de cuidado.</p>}
 <p>Una foto por pieza terminada, incluso si reúne varias personas. Solo se imprimirán las fotos cargadas. Reverso en blanco · 84,2 × 112,2 mm.</p>
 {j.fotos.map((f,i)=><Foto key={f.id} f={f} index={i} cambiar={a=>patch({fotos:j.fotos.map(x=>x===f?{...x,...a}:x),solo:''})} quitar={()=>patch({fotos:j.fotos.filter(x=>x!==f),solo:''})}/>)}
 <button onClick={()=>patch({fotos:[...j.fotos,vacia()]})}>Añadir foto</button>
 <label>Imprimir<select value={j.solo} onChange={e=>patch({solo:e.target.value})}><option value="">Todo el pedido</option>{tarjetas(j).map(t=><option value={t.key} key={t.key}>{Number(t.key)+1} · {t.label}</option>)}</select></label>
 {j.registro.impresa?<p>Impresión registrada.</p>:<button onClick={()=>accion(async()=>{const registro=await obtener(j.id,{operacion:'imprimir',version:j.registro.version});patch({registro})})}>Marcar como impresa</button>}</>}
 </section>})}
 {jobs.length>0&&<><button className="main" onClick={()=>generar(false)}>PDF · Cartulina</button><button className="main" onClick={()=>generar(true)}>PDF · Sobres en bond</button></>}</fieldset>
 <p role="status">{busy?'Preparando…':msg}</p>
 {doc&&<><a download={doc.name} href={doc.url}>Descargar {doc.name}</a><a target="_blank" rel="noopener" href={doc.url}>Abrir para imprimir</a><iframe title="Vista privada del taller" width="100%" height="600" src={doc.url}/></>}
 </section>
}
