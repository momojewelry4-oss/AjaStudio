import {AgendaPedido} from '../Agenda.jsx';
import Papeleria from '../Papeleria';
import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PROYECTO_URL,CLAVE_PUBLICABLE} from '../admin/config';
import CodigoPedido from '../cliente/CodigoPedido';
import EstilosPedido from '../cliente/EstilosPedido';
import SeguimientoPedido from '../cliente/SeguimientoPedido';
import InformacionComercial from '../InformacionComercial';
import {comprimirWebp} from '../comprimirWebp';
import '../pedido/pedido.css';
const endpoint=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim()+'/functions/v1/aja-pago-real';
const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
const token=new URLSearchParams(location.hash.slice(1)).get('token')||'';
const money=n=>n==null?'Por confirmar':new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
const labels={anticipo:'Anticipo del 50 %',saldo:'Saldo restante',completo:'Pago completo'};
const methods={mercadopago:'Mercado Pago · pagos con tarjeta',breb:'Bre-B · transferencia por llave'};
const states={creado:'Preparando',pendiente:'Pendiente de confirmar',aprobado:'Confirmado',rechazado:'Rechazado',cancelado:'Cancelado',expirado:'Vencido',reembolsado:'Reembolsado',en_disputa:'En revisión'};
async function request(accion,datos={},form){
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Necesitas el enlace privado del taller.');
 const controller=accion==='estado'?new AbortController():null;
 const limite=controller?setTimeout(()=>controller.abort(),15000):null;
 try{
  const r=await fetch(endpoint,{method:'POST',headers:form?{apikey:key}:{apikey:key,'Content-Type':'application/json'},body:form||JSON.stringify({accion,token,...datos}),cache:'no-store',referrerPolicy:'no-referrer',...(controller?{signal:controller.signal}:{})});
  const d=await r.json();if(!r.ok){const e=Error(d.error||'No se pudo consultar el pedido.');e.status=r.status;throw e}return d;
 }catch(e){
  if(controller?.signal.aborted)throw Error('La consulta tardó demasiado. Pulsa Actualizar pedido para volver a intentar.');
  throw e;
 }finally{if(limite!==null)clearTimeout(limite)}
}
function App(){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[medio,setMedio]=useState(''),[email,setEmail]=useState(''),[file,setFile]=useState(null),[accepted,setAccepted]=useState(false);
 const lock=useRef(false),inicio=useRef(null),mostrar=useRef(false);
 useEffect(()=>{
  if(mostrar.current&&inicio.current){
   mostrar.current=false;
   inicio.current.focus({preventScroll:true});
   inicio.current.scrollIntoView({block:'start'});
  }
 },[data]);
 async function run(accion,datos={},photo=false){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{let form;
   if(photo){if(!file)throw Error('Selecciona el comprobante.');form=new FormData();form.append('token',token);form.append('pago_id',data.activo.id);form.append('archivo',await comprimirWebp(file),'comprobante.webp')}
   const d=await request(accion,datos,form);mostrar.current=photo&&d.activo?.medio==='breb'&&d.activo.estado==='pendiente';setData(d);setAccepted(false);if(photo)setFile(null);
  }catch(e){if(e.status===401||e.status===403)setData(null);setError(e.message)}finally{lock.current=false;setBusy(false)}
 }
 useEffect(()=>{run('estado')},[]);
 const options=data?.opciones||{},a=data?.activo,q=options[medio],ready=!!q&&accepted&&!busy;
 return <main className="pay"><div className="pay-brand">ajá<span>STUDIO</span></div><section className="pay-card">
  <h1>Mi pedido</h1><p className="pay-intro">Consulta el avance de tu creación y el estado de tus pagos.</p>
  {data?.esperando_registro?<p className="pay-warning">Tus fotos y datos están guardados. <a href={'./index.html?solicitud=privada'+location.hash}>Volver a tu compra para retomar el pago</a></p>:data&&<>
   <div className="pay-ref">Referencia <strong>{data.referencia}</strong></div>
   {!['cancelada','enviada','entregada'].includes(data.estado)&&<AgendaPedido token={token} revision={data}/>}
   <h2 id="pagos" className="pay-section-title">Pagos de tu pedido</h2>
   <div className="pay-amount"><span>Total del pedido</span><strong>{money(data.total_cop)}</strong></div>
   {data.productos?.length>0&&<details style={{margin:'10px 0'}}><summary>Resumen de creaciones</summary><ul>{data.productos.map((p,i)=><li key={i}>{p.cantidad} × {p.estilo||p.linea} · {p.medida_cm} cm · {money(p.total_linea_cop)}</li>)}</ul>{data.desglose&&<dl><div><dt>Productos</dt><dd>{money(data.desglose.subtotal_cop)}</dd></div><div><dt>Descuento</dt><dd>{money(data.desglose.descuento_cop)}</dd></div><div><dt>Envío</dt><dd>{money(data.desglose.costo_envio_cop)}</dd></div></dl>}</details>}
   <InformacionComercial info={data.info_comercial}/>
   <dl><div><dt>Abonado al pedido</dt><dd>{money(data.pagado_cop)}</dd></div><div><dt>Saldo del pedido</dt><dd>{money(data.saldo_cop)}</dd></div></dl>
   {!data.habilitado&&<p className="pay-warning">Los pagos en línea aún no están habilitados. No transfieras ni realices un pago desde este enlace.</p>}
   {data.motivo&&<p className={data.motivo==='Pagado'?'pay-success':'pay-warning'}>{data.motivo}</p>}
   {data.cobro_externo&&<p className="pay-warning">Hay un cobro pendiente gestionado por el taller. Comunícate antes de realizar otro pago.</p>}
   {data.intentos?.length>0&&<ul className="pay-list">{data.intentos.map(i=><li key={i.id}><div><strong>{labels[i.finalidad]} · {i.medio==='breb'?'Bre-B':'Mercado Pago'}</strong><small>{states[i.estado]||i.estado}</small></div><b>{money(Number(i.monto_cop)+Number(i.recargo_cop))}</b></li>)}</ul>}
   {Object.keys(options).length>0&&<><fieldset className="pay-methods"><legend>Elige cómo pagar</legend>{Object.values(options).map(o=><label className={'pay-method '+(medio===o.medio?'chosen':'')} key={o.medio}><input type="radio" name="medio" checked={medio===o.medio} onChange={()=>{setMedio(o.medio);setAccepted(false)}}/><span>{methods[o.medio]}</span><b>{money(o.total_cobro_cop)}</b></label>)}</fieldset>
   {q&&<form onSubmit={e=>{e.preventDefault();if(ready)run('pagar',{medio:q.medio,finalidad:q.finalidad,total_cobro_cop:q.total_cobro_cop,email,condiciones_confirmadas:true})}}><div className="pay-checkout-summary"><h2>{labels[q.finalidad]}</h2><dl><div><dt>Abono al pedido</dt><dd>{money(q.monto_cop)}</dd></div><div><dt>Cargo del medio de pago {q.medio==='mercadopago'?'('+data.recargo_bps/100+' %)':''}</dt><dd>{money(q.recargo_cop)}</dd></div><div className="pay-total-now"><dt>Total a pagar ahora</dt><dd>{money(q.total_cobro_cop)}</dd></div></dl></div>
   {q.medio==='mercadopago'&&<label className="pay-proof">Correo para Mercado Pago<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label>}
   <label className="pay-method"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> Confirmo el importe, medio de pago y las condiciones de compra.</label>
   <button className="pay-button" disabled={!ready}>{q.medio==='breb'?'Ver llave Bre-B':'Preparar pago con Mercado Pago'}</button>
   </form>}</>}
   {a&&<section className="pay-checkout-summary"><h2>{labels[a.finalidad]} · {states[a.estado]}</h2><dl><div><dt>Abono</dt><dd>{money(a.monto_cop)}</dd></div><div><dt>Cargo</dt><dd>{money(a.recargo_cop)}</dd></div><div className="pay-total-now"><dt>Total</dt><dd>{money(a.total_cobro_cop)}</dd></div></dl>
   {a.checkout_url&&<a className="pay-button" href={a.checkout_url} target="_blank" rel="noopener noreferrer">Ir a Mercado Pago</a>}
   {a.reintentar&&<button className="pay-button" disabled={busy} onClick={()=>{if(window.confirm('¿Confirmas el importe y las condiciones del cobro ya iniciado?'))run('pagar',{medio:a.medio,finalidad:a.finalidad,total_cobro_cop:a.total_cobro_cop,condiciones_confirmadas:true})}}>Recuperar enlace del cobro iniciado</button>}
   {a.medio==='breb'&&a.estado==='creado'&&<>{a.breb_llave&&<div className="pay-copy"><p>Transfiere exactamente {money(a.total_cobro_cop)} a esta llave.</p><code>{a.breb_llave}</code><p>Titular: {a.breb_titular}</p></div>}<div className="pay-proof"><label>Si ya transferiste, adjunta el comprobante<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="pay-button" disabled={!file||busy} onClick={()=>run('subir_breb',{},true)}>Enviar comprobante</button></div></>}
   {a.medio==='breb'&&a.estado==='pendiente'&&<p ref={inicio} role="status" tabIndex={-1} className="pay-warning">¡Recibimos tu comprobante! Ya puedes personalizar la papelería y, si pediste personitas, elegir su estilo. El pago sigue pendiente de verificación.</p>}
   </section>}
  </>}
  {error&&<p role="alert" className="pay-warning">{error}</p>}
  <button className="pay-secondary" disabled={busy} onClick={()=>run('estado')}>{busy?'Consultando…':'Actualizar pedido'}</button>
  {data?.intentos?.some(i=>i.medio==='mercadopago')&&<button className="pay-secondary" disabled={busy} onClick={()=>run('verificar')}>Consultar resultado en Mercado Pago</button>}
 </section>
 {data&&!data.esperando_registro&&<><EstilosPedido token={token} revision={data}/> {data.estado!=='cancelada'&&(data.pagado_cop>0||(a?.medio==='breb'&&a.estado==='pendiente'))&&<Papeleria referencia={data.referencia} token={token}/>}{data.estado!=='cancelada'&&<section className="pay-card pay-followup"><CodigoPedido token={token}/></section>}<section className="pay-card pay-followup"><SeguimientoPedido estado={data.estado} saldo={data.saldo_cop} token={token} revision={data}/></section></>}
 <a className="cliente-retorno" href="/mi-pedido.html">Consultar un pedido con su código</a><p className="pay-foot">Ajá Studio · Este enlace es privado. No lo compartas públicamente.</p></main>
}
createRoot(document.getElementById('root')).render(<App/>);
