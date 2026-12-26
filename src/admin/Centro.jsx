import {useState,useEffect,useRef} from 'react';
import {seguimiento} from '../cliente/api';
import {supabase} from './cliente';
import {tarjetas,dividir,foto,pdf,pdfColor} from './documentos.mjs';
import {cola,imagen,recorte} from './pendientes.mjs';
import {distribuir,nombrePieza,sobres} from '../paquetes.mjs';
const nueva=gris=>({img:null,zoom:1,x:0,y:0,gris});
function Foto({f,cambia,error}){
 const ref=useRef(),w=f.gris?421:367,h=f.gris?561:525;
 useEffect(()=>{if(f.img){const g=ref.current.getContext('2d');g.clearRect(0,0,w,h);foto(g,f,w,h)}},[f,w,h]);
 async function leer(e){
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{cambia({...nueva(f.gris),img:await imagen(file)})}catch{error('Prueba con JPG, PNG o WebP.')}
 }
 return <article><strong>{f.gris?'Grises · 84,2 × 112,2 mm':'Color · 36,7 × 52,5 mm'}</strong>
 <input type="file" accept="image/jpeg,image/png,image/webp" onChange={leer}/>
 {f.img&&<><canvas ref={ref} width={w} height={h} style={{width:150}}/>
 {['zoom','x','y'].map((k,i)=><label key={k}>{['Ampliar','Horizontal','Vertical'][i]}<input type="range" min={i?-1:1} max={i?1:4} step=".01" value={f[k]} onChange={e=>cambia({...f,[k]:+e.target.value})}/></label>)}
 <button onClick={()=>cambia(nueva(f.gris))}>Quitar imagen</button></>}</article>
}
async function sesion(){
 const session=(await supabase.auth.getSession()).data.session;
 if(!session?.access_token)throw Error('Inicia sesión de nuevo en el taller.');
 return session
}
async function obtener(id,extra={}){
 return (await seguimiento('papeleria_taller',{pedido_id:id,...extra},(await sesion()).access_token)).registro
}
function codigo(j,i){return j.ref+' · '+(i+1)+'/'+j.partes.length}
function firma(r){return JSON.stringify([r?.registro_num,r?.ficha?.miembros?.map(m=>[m.tipo,m.nombre,m.mismo]),r?.ficha?.paquetes?.map(p=>p.ids)])}
function contador(n){return n+' fotos · '+Math.ceil(n/18)+' hojas · '+(n?(18-n%18)%18:18)+' espacios libres'}
export default function Centro({pedidos,cliente,productos,abrir,inicial}){
 const [jobs,set]=useState([]),[busca,buscar]=useState(''),[msg,aviso]=useState(''),[busy,ocupado]=useState(false),[doc,ver]=useState(null);
 const [lista,listar]=useState([]),[elegidas,elegir]=useState([]),[fallo,err]=useState('');
 useEffect(()=>()=>{if(doc)URL.revokeObjectURL(doc.url)},[doc]);
 async function cargar(guardar=[],quitar=[]){
  const pendientes=await cola((await sesion()).user.id,guardar,quitar);
  listar(pendientes);elegir(pendientes.map(p=>p.key));err('')
 }
 useEffect(()=>{cargar().catch(()=>err('No se pudo leer la cola local. Puedes imprimir directamente.'))},[]);
 function cambiar(id,datos){ver(null);aviso('');set(all=>all.map(j=>j.id===id?{...j,...(typeof datos==='function'?datos(j):datos)}:j))}
 async function accion(fn){
  ocupado(true);ver(null);aviso('');
  try{await fn()}catch(e){aviso(e.message||'No se pudo completar. Revisa la conexión.')}finally{ocupado(false)}
 }
 function agregar(p){return accion(async()=>{
  if(!p)throw Error('Pedido no disponible.');
  const registro=await obtener(p.id),d=registro?.ficha,ps=productos(p).slice().sort((a,b)=>a.posicion-b.posicion);
  const cm=ps.length===1&&!ps[0].precio_mascotica_cop&&ps[0].linea!=='personalizada'?ps[0].medida_cm:'';
  const partes=d?distribuir(ps,d).map(a=>({...a,para:a.para||d.para||d['para'+d.miembros?.[a.ids[0]]?.regaloId]||'',color:nueva(false),gris:nueva(true)})):[];
  const job={id:p.id,ref:p.referencia,cliente:cliente(p),registro,partes,pieza:'',reimprimir:'',fecha:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Bogota'}),cm:(d?.miembros||[]).map(()=>cm||'')};
  set(all=>all.some(j=>j.id===p.id)?all.map(j=>j.id!==p.id?j:{...job,fecha:j.fecha,partes:partes.map((a,i)=>firma(j.registro)===firma(registro)&&j.partes[i]?{...a,gris:j.partes[i].gris,color:j.partes[i].color}:a)}):[...all,job])
 })}
 useEffect(()=>{const p=pedidos.find(p=>p.id===inicial);if(p)agregar(p)},[inicial]);
 const fotos=jobs.flatMap(j=>j.partes.flatMap((p,i)=>p.color.img&&(j.pieza===''||+j.pieza===i)&&!j.reimprimir?[{id:j.id,key:j.id+'-'+i,codigo:codigo(j,i),color:p.color,firma:firma(j.registro),version:j.registro?.version}]:[]));
 async function revisar(js){
  for(const j of js){
   const r=await obtener(j.id);
   if(!r||r.version!==j.registro?.version)throw Error('Actualiza las respuestas de '+j.ref+' antes de imprimir.');
   if(j.partes.some(p=>!p.ids.length&&!r.ficha.omitir))throw Error('Revisa las figuras de '+j.ref+' en el pedido.');
  }
 }
 const mostrar=(blob,tipo,keys=[])=>ver({url:URL.createObjectURL(blob),name:'Aja-'+tipo+'.pdf',keys});
 function generar(bond){accion(async()=>{
  await revisar(jobs);
  if(bond&&jobs.some(j=>!j.registro.ficha.omitir&&j.partes.some(p=>!p.para.trim())))throw Error('Completa los destinatarios de los sobres.');
  mostrar(await pdf(jobs,bond),bond?'Sobres':'Grises')
 })}
 function color(guardar){accion(async()=>{
  await revisar(jobs.filter(j=>fotos.some(f=>f.id===j.id)));
  if(!guardar)return mostrar(await pdfColor(fotos),'Color');
  const datos=[];
  for(const {color,...f} of fotos)datos.push({...f,blob:await recorte(color)});
  await cargar(datos);aviso('Fotos guardadas en Pendientes. Cada pieza ocupa un solo espacio.')
 })}
 const seleccion=lista.filter(a=>elegidas.includes(a.key));
 function pendientes(){accion(async()=>{
  const docs=new Map(),filas=[];
  for(const f of seleccion){
   if(!docs.has(f.id))docs.set(f.id,await obtener(f.id));
   if(firma(docs.get(f.id))!==f.firma)throw Error('Cambió el pedido '+f.codigo+'. Revisa y vuelve a añadir su foto.');
   filas.push({codigo:f.codigo,color:{...nueva(false),img:await imagen(f.blob)}})
  }
  mostrar(await pdfColor(filas),'Color-lote',seleccion.map(f=>f.key))
 })}
 return <section className="aja-centro"><style>{'.aja-centro{color:#39382e}.aja-centro fieldset{min-width:0;border:none;padding:0}.aja-centro section,.aja-centro article{padding:16px;background:#fffdf7;border:1px solid #daceba;border-radius:18px;margin:12px 0}.aja-centro article{display:inline-grid;vertical-align:top;margin:6px;max-width:100%;gap:8px}.aja-centro input,.aja-centro select,.aja-centro button,.aja-centro a{max-width:100%;border-radius:13px;background:white;color:#703942;padding:9px;border:1px solid #daceba;margin:4px;cursor:pointer}.aja-centro button.main,.aja-centro a{background:#703942;color:white;display:inline-block}.aja-centro label{display:block}.aja-centro input[type=checkbox]{width:auto}'}</style>
 <h2>Centro de impresión</h2>
 <p>Carta · 100 % · una cara. Guarda las fotos a color en Pendientes antes de salir. Los demás ajustes duran hasta cerrar esta pantalla.</p>
 <fieldset disabled={busy}>
 <section><h3>Color pendiente · {lista.length}</h3><small>Solo en este navegador y cuenta. Borrar los datos del sitio elimina las fotos.</small>
 {fallo&&<p role="alert">{fallo}</p>}
 {lista.length>0&&<><p>{contador(seleccion.length)}</p>
 <button onClick={()=>elegir(elegidas.length===lista.length?[]:lista.map(p=>p.key))}>{elegidas.length===lista.length?'Desmarcar todas':'Seleccionar todas'}</button>
 {lista.map(p=><label key={p.key}><input type="checkbox" checked={elegidas.includes(p.key)} onChange={e=>elegir(e.target.checked?[...elegidas,p.key]:elegidas.filter(k=>k!==p.key))}/>{p.codigo}</label>)}
 <button className="main" disabled={!seleccion.length} onClick={pendientes}>PDF · Lote a color</button>
 <button disabled={!seleccion.length} onClick={()=>{if(confirm('¿Quitar las fotos seleccionadas de este navegador?'))accion(()=>cargar([],elegidas))}}>Quitar seleccionadas</button></>}</section>
 <input placeholder="Código o nombre" value={busca} onChange={e=>buscar(e.target.value)}/>
 <select value="" onChange={e=>{const p=pedidos.find(p=>p.id===e.target.value);if(p)agregar(p)}}><option value="">Añadir pedido al lote…</option>{pedidos.filter(p=>!jobs.some(j=>j.id===p.id)&&(p.referencia+' '+cliente(p)).toLowerCase().includes(busca.toLowerCase())).map(p=><option key={p.id} value={p.id}>{p.referencia} · {cliente(p)}</option>)}</select>
 {jobs.map(j=>{
 const patch=a=>cambiar(j.id,a),d=j.registro?.ficha;
 const editar=(i,a)=>patch(prev=>({partes:prev.partes.map((p,k)=>k===i?{...p,...a}:p),reimprimir:''}));
 const muestra=d&&j.pieza!==''?dividir({...j,reimprimir:''},false)[0]:null;
 return <section key={j.id}><h3>{j.ref} · {j.cliente}</h3>
 <button onClick={()=>abrir(j.id)}>Editar pedido</button><button onClick={()=>agregar(pedidos.find(p=>p.id===j.id))}>Actualizar respuestas</button>
 <button onClick={()=>{set(jobs.filter(x=>x!==j));ver(null)}}>Quitar del lote</button>
 {!d?<p>Abre el pedido, guarda la papelería y pulsa Actualizar respuestas.</p>:<>
 <p>{j.partes.length} paquetes · {sobres(j.partes,d).length} sobres</p>
 {!d.omitir?<><label>Fecha<input type="date" value={j.fecha} onChange={e=>patch({fecha:e.target.value})}/></label>
 {d.miembros.map((m,i)=><label key={i}>{m.nombre} · cm <input type="number" min=".1" max="999" step=".1" value={j.cm[i]} onChange={e=>patch({cm:j.cm.map((v,k)=>k===i?e.target.value:v)})}/></label>)}
 {j.partes.length>1&&<button onClick={()=>patch({partes:j.partes.map(p=>({...p,para:j.partes[0].para}))})}>Usar el primer destinatario en todos</button>}</>:<p>Solo guía y fotos cargadas.</p>}
 {j.partes.map((p,i)=><section key={i}><strong>{codigo(j,i)} · {nombrePieza(p,d)}</strong>
 {!d.omitir&&<label>Para<input maxLength={40} value={p.para} onChange={e=>editar(i,{para:e.target.value})}/></label>}
 {['gris','color'].map(k=><span key={k}><Foto f={p[k]} cambia={f=>editar(i,{[k]:f})} error={aviso}/>
 {i>0&&j.partes[0][k].img&&<button onClick={()=>editar(i,{[k]:{...j.partes[0][k]}})}>Usar primera imagen {k==='color'?'a color':'en grises'}</button>}</span>)}</section>)}
 <label>Imprimir<select value={j.pieza} onChange={e=>patch({pieza:e.target.value,reimprimir:''})}><option value="">Todo el pedido</option>{j.partes.map((p,i)=><option key={i} value={i}>Paquete {i+1} · {p.para}</option>)}</select></label>
 {muestra&&<label>Reimprimir<select value={j.reimprimir} onChange={e=>patch({reimprimir:e.target.value})}><option value="">Paquete completo</option>{tarjetas(muestra).map(t=><option key={t.key} value={t.key}>{t.label}</option>)}</select></label>}
 {j.registro.impresa?<p>Tarjetas impresas.</p>:<button onClick={()=>accion(async()=>{const registro=await obtener(j.id,{operacion:'imprimir',version:j.registro.version});patch({registro})})}>Marcar tarjetas impresas</button>}</>}
 </section>})}
 {jobs.length>0&&<><button className="main" onClick={()=>generar(false)}>PDF · Cartulina en grises</button><button className="main" onClick={()=>generar(true)}>PDF · Sobres en bond</button>
 <h3>Fotos a color · {contador(fotos.length)}</h3>
 <small>Solo se incluyen las fotos a color cargadas. Guardarlas de nuevo reemplaza la foto pendiente de esa pieza.</small><br/>
 <button disabled={!fotos.length} onClick={()=>color(true)}>Guardar en Pendientes</button><button className="main" disabled={!fotos.length} onClick={()=>color(false)}>PDF · Color directo</button></>}
 </fieldset><p role="status">{busy?'Preparando…':msg}</p>
 {doc&&<><a download={doc.name} href={doc.url}>Descargar {doc.name}</a><a target="_blank" rel="noopener" href={doc.url}>Abrir para imprimir</a>
 {!!doc.keys.length&&<button onClick={()=>{if(confirm('¿Ya imprimiste estas fotos? Se quitarán de Pendientes.'))accion(()=>cargar([],doc.keys))}}>Marcar fotos impresas</button>}
 <iframe title="Vista privada del taller" width="100%" height="600" src={doc.url}/></>}
 </section>
}
