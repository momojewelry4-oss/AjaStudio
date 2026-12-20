import {useState,useEffect,useRef,useCallback} from 'react';
import {supabase,DEMO} from './cliente';
import {pesos} from './NuevoPedido';
import {Revision} from './BrebPrueba';
const finales={anticipo:'Anticipo',saldo:'Saldo',completo:'Completo'};
const estados={creado:'Preparando',pendiente:'Pendiente',aprobado:'Aprobado',rechazado:'Rechazado',cancelado:'Cancelado',vencido:'Vencido',reembolsado:'Reembolsado',revision:'Revisión'};
const hora=v=>v?new Date(v).toLocaleString('es-CO',{timeZone:'America/Bogota',dateStyle:'short',timeStyle:'short'}):'—';
export default function PagosPrueba({pedido}){
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const [resumen,setResumen]=useState(null),[estadoError,setEstadoError]=useState(''),[loaded,setLoaded]=useState(false);
 const lock=useRef(false),mounted=useRef(true);
 const cargar=useCallback(async()=>{
  if(DEMO||!supabase||lock.current)return;
  lock.current=true;
  try{
   const {data,error:e}=await supabase.rpc('aja_admin_mp_prueba_estado',{p_pedido:pedido.id});
   if(e)throw Error('No se pudo consultar la última simulación. Comprueba la migración de notificaciones.');
   if(mounted.current){setResumen(data);setEstadoError('');setLoaded(true);}
  }catch(e){if(mounted.current)setEstadoError(e.message)}finally{lock.current=false}
 },[pedido.id]);
 useEffect(()=>{
  mounted.current=true;
  if(DEMO)return;
  cargar();
  const revisar=()=>{if(document.visibilityState==='visible')cargar()};
  const timer=setInterval(revisar,15000);
  document.addEventListener('visibilitychange',revisar);
  window.addEventListener('focus',revisar);
  return()=>{mounted.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',revisar);window.removeEventListener('focus',revisar)};
 },[cargar]);
 async function invoke(body){
  const {data,error:e}=await supabase.functions.invoke('aja-mp-prueba',{body});
  if(e){let m;try{m=(await e.context.json()).error}catch{m=null}throw Error(m||'No se pudo conectar con aja-mp-prueba. Verifica que esté desplegada.')}
  return data;
 }
 async function generar(){
  setBusy(true);setError('');setCopied(false);
  try{
   const data=await invoke({accion:'crear_enlace_mixto',pedido_id:pedido.id});
   if(!/^[0-9a-f]{64}$/.test(data?.token||''))throw Error('Respuesta inválida.');
   setUrl(new URL('pedido.html#token='+data.token,window.location.href).href);
   await cargar();
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function verificar(){
  setBusy(true);setError('');
  try{
   const r=await invoke({accion:'verificar_admin',pedido_id:pedido.id});
   if(!r?.ok)throw Error('No se pudo comprobar el pago.');
   await cargar();
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function copiar(){try{await navigator.clipboard.writeText(url);setCopied(true)}catch{setCopied(false)}}
 return <section className="t-panel t-mp-test-panel" style={{margin:'16px 0'}}>
  <h3>Pagos combinados · pruebas</h3>
  <p className="t-note">Simula el {pedido.plan_pago==='anticipo'?'anticipo del 50% y el saldo restante':'pago completo'}. En cada etapa el cliente elige Bre-B sin recargo o Mercado Pago con el 5 %. Un solo saldo simulado; no cambia los pagos reales ni la producción.</p>
  {!DEMO&&resumen&&<div className="t-mp-test-summary" aria-live="polite"><div className="t-mp-summary-head"><strong>{resumen.mixto?'Última simulación combinada':'Simulación anterior de Mercado Pago'}</strong><span>{hora(resumen.creado_en)}</span></div><div className="t-mp-summary-totals"><div><span>Abonado al pedido</span><b>{pesos(resumen.pagado_cop)}</b></div><div><span>Saldo simulado</span><b>{pesos(resumen.saldo_cop)}</b></div>{resumen.recargo_pagado_cop!=null&&<><div><span>Cargo cobrado en pruebas</span><b>{pesos(resumen.recargo_pagado_cop)}</b></div><div><span>Total cobrado en pruebas</span><b>{pesos(resumen.total_cobrado_cop)}</b></div></>}</div>
   {resumen.intentos.length===0?<p className="t-note">Aún no se ha preparado un cobro de prueba.</p>:resumen.intentos.map(i=>i.medio==='breb'?<Revision key={i.id} i={i} onChange={cargar} mixto/>:<div className="t-mp-test-row" key={i.finalidad}><div><b>{finales[i.finalidad]} · Mercado Pago · {pesos(i.monto_cop)}</b>{i.recargo_cop>0&&<small>Cargo: {pesos(i.recargo_cop)} · Cobro total: {pesos(i.total_cobro_cop)}</small>}<small>{i.webhook_en?'Notificación recibida: '+hora(i.webhook_en):i.consultado_en?'Consulta manual: '+hora(i.consultado_en):'Esperando notificación'}</small>{i.mp_order_id&&<details><summary>ID de orden de prueba</summary><code>{i.mp_order_id}</code></details>}</div><span className={'t-mp-status '+(i.estado==='aprobado'?'ok':'')}>{estados[i.estado]||i.estado}</span></div>)}
   <p className="t-note">La información se actualiza mientras tengas abierto este pedido. Puedes consultar Mercado Pago manualmente si lo necesitas.</p>
   {resumen.intentos.some(i=>i.medio!=='breb')&&<button type="button" className="t-outline t-wide" disabled={busy} onClick={verificar}>Consultar resultado en Mercado Pago</button>}
  </div>}
  {!DEMO&&loaded&&!resumen&&<p className="t-note">Todavía no hay una simulación para este pedido.</p>}
  {estadoError&&<p className="t-alert" role="alert">{estadoError}</p>}
  {DEMO?<p className="t-note">Conecta Supabase para generar el enlace de prueba.</p>:<button type="button" className="t-primary" disabled={busy||!pedido.total_cop||pedido.por_cotizar||pedido.estado==='cancelada'} onClick={generar}>{busy?'Procesando…':url||resumen?'Crear otra simulación combinada':'Generar enlace de pago combinado'}</button>}
  {url&&<div style={{display:'grid',gap:8,marginTop:12}}><label htmlFor="mp-link">Enlace privado de prueba</label><input id="mp-link" readOnly value={url} onFocus={e=>e.target.select()} style={{width:'100%',padding:10,border:'1px solid #d6c4be',borderRadius:8}}/><div style={{display:'flex',gap:12,flexWrap:'wrap'}}><button type="button" className="t-text" onClick={copiar}>{copied?'Copiado ✓':'Copiar enlace'}</button><a href={url} target="_blank" rel="noopener noreferrer" className="t-text">Abrir simulador ↗</a></div><small>El enlace dura 24 horas. Cópialo a incógnito. Usa solo tarjetas y comprobantes ficticios.</small></div>}
  {error&&<p className="t-alert" role="alert">{error}</p>}
 </section>
}
