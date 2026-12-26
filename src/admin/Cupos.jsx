import {useEffect,useState} from 'react';
import {supabase} from './cliente';
const dias=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const corto=d=>d?d.split('-').reverse().join('/'):'—';
const nombres={alejandra:'Alejandra',sergio:'Sergio'};
const numero=v=>v===''?null:Number(v);
export default function Cupos({dia,ir,abrir,pedidos}){
 const lunes=dias(dia,-((new Date(dia+'T00:00:00Z').getUTCDay()+6)%7));
 const [datos,set]=useState(null),[valores,edit]=useState({}),[msg,decir]=useState(''),[busy,espera]=useState(false),[recarga,reload]=useState(0);
 const [sucio,cambio]=useState(false);
 useEffect(()=>{
  let vivo=true;
  if(sucio||busy)return;
  supabase.rpc('aja_semana_taller',{p_lunes:lunes}).then(({data,error})=>{
   if(!vivo)return;
   if(error||!data){decir(error?.message||'No pudimos consultar los cupos.');return}
   set(data);edit({alejandra:data.alejandra??'',sergio:data.sergio??''});
  });
  return ()=>{vivo=false};
 },[lunes,pedidos,recarga,sucio,busy]);
 async function guardar(e){
  e.preventDefault();espera(true);decir('');
  try{
   const {data,error}=await supabase.rpc('aja_semana_taller',{p_lunes:lunes,p_guardar:true,p_revision:datos.revision,p_alejandra:numero(valores.alejandra),p_sergio:numero(valores.sergio)});
   if(error)throw error;
   set(data);cambio(false);decir('Cupos guardados.');
  }catch(e){decir(e.message||'No se pudo guardar.')}finally{espera(false)}
 }
 return <section className="t-panel" style={{marginBottom:20}}>
 <div className="t-calendar-head"><button className="t-outline" disabled={busy} onClick={()=>ir(dias(lunes,-7))} aria-label="Semana anterior">←</button><h2>Cupos · {corto(lunes)} al {corto(dias(lunes,6))}</h2><button className="t-outline" disabled={busy} onClick={()=>ir(dias(lunes,7))} aria-label="Semana siguiente">→</button></div>
 <p>Un cupo por pedido en la semana de inicio. Vacío deja la semana sin límite. Cero cierra la agenda para esa persona.</p>
 {datos&&<form className="t-form" onSubmit={guardar}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:14}}>
 {Object.entries(nombres).map(([id,nombre])=>{
 const n=datos.pedidos.filter(p=>p.persona===id).length,lim=numero(valores[id]);
 return <label key={id} style={{background:'#faf4ec',color:'#512933',padding:16,borderRadius:14}}>{nombre}
 <input type="number" min="0" max="9999" step="1" placeholder="Sin límite" disabled={busy} value={valores[id]} onChange={e=>{edit({...valores,[id]:e.target.value});cambio(true);decir('Cambios sin guardar')}}/>
 <span>{n} agendados · {lim===null?'Sin límite':n>=lim?'Semana llena':(lim-n)+' disponibles'}</span>
 {lim!==null&&n>lim&&<small>Se mantienen los pedidos anteriores.</small>}</label>})}</div>
 <p>Próximo turno si ambos tienen cupo · {datos.turno}</p>
 <button className="t-btn" disabled={busy||!sucio}>{busy?'Guardando…':'Guardar cupos'}</button>
 </form>}
 <button type="button" className="t-outline" disabled={busy} onClick={()=>{cambio(false);reload(n=>n+1);decir('')}}>{sucio?'Descartar y recargar':'Actualizar'}</button> <span role="status">{msg}</span>
 {datos&&<details style={{marginTop:12}}><summary>Ver pedidos de la semana ({datos.pedidos.length})</summary>
 {datos.pedidos.map(p=><button key={p.id} className="t-outline" style={{display:'block',margin:'7px 0'}} onClick={()=>abrir(p.id)}>{p.ref} · {nombres[p.persona]||'Sin asignar'} · {p.inicio?'Inicio '+corto(p.inicio):'Semana de registro'} · Preparación {corto(p.lista)}</button>)}</details>}
 </section>
}
