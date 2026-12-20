import {useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {PROYECTO_URL,CLAVE_PUBLICABLE} from '../admin/config';
import {comprimirWebp} from '../comprimirWebp';
import './pedido.css';
const url=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim();
const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
const token=new URLSearchParams(location.hash.slice(1)).get('token')||'';
const money=n=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
const labels={anticipo:'Anticipo del 50%',saldo:'Saldo restante',completo:'Pago completo'};
const states={creado:'Preparando',pendiente:'Pendiente',aprobado:'Aprobado (prueba)',rechazado:'Rechazado',cancelado:'Cancelado',vencido:'Vencido',reembolsado:'Reembolsado',revision:'En revisión'};
const medios={mercadopago:'Mercado Pago',breb:'Bre-B'};
async function request(accion,quote,form){
 if(!/^[0-9a-f]{64}$/.test(token))throw Error('Necesitas el enlace privado generado en el panel de Ajá Studio.');
 const r=await fetch(url+'/functions/v1/aja-mp-prueba',{method:'POST',headers:form?{apikey:key}:{'Content-Type':'application/json',apikey:key},body:form||JSON.stringify({accion,token,...(accion==='pagar'&&quote?{finalidad:quote.finalidad,total_cobro_cop:quote.total_cobro_cop}:{})}),cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json();
 if(!r.ok||d.modo!=='prueba')throw Error(d.error||'No pudimos conectar con el simulador.');
 return d;
}
function App(){
 const [data,setData]=useState(null),[busy,setBusy]=useState(true),[err,setErr]=useState('');
 const [selection,setSelection]=useState(null),[file,setFile]=useState(null),[copied,setCopied]=useState(false);
 const busyRef=useRef(true),sequence=useRef(0),mounted=useRef(true),input=useRef(null);
 useEffect(()=>{mounted.current=true;const runId=++sequence.current;request('consultar').then(d=>{if(mounted.current&&runId===sequence.current)setData(d)}).catch(e=>{if(mounted.current&&runId===sequence.current)setErr(e.message)}).finally(()=>{if(mounted.current&&runId===sequence.current){busyRef.current=false;setBusy(false)}});return()=>{mounted.current=false}},[]);
 const items=data?.intentos||[],next=items.at(-1),finished=data&&data.saldo_cop===0,blocked=items.some(i=>['rechazado','cancelado','vencido','reembolsado','revision'].includes(i.estado));
 const options=data?.opciones;
 const quote=options?(selection?.fase===data?.cotizacion?.finalidad?options[selection.medio]:null):data?.cotizacion;
 const method=quote?.medio||'mercadopago';
 const rate=data?.recargo_bps/100;
 const validQuote=quote&&Number.isSafeInteger(quote.total_cobro_cop)&&quote.total_cobro_cop===quote.monto_cop+quote.recargo_cop&&Number.isFinite(rate);
 const canPay=data&&!finished&&!blocked&&(!next||next.estado==='creado'||next.estado==='aprobado');
 const link=next?.estado==='pendiente'&&next.checkout_url;
 const reviewing=next?.medio==='breb'&&['creado','pendiente'].includes(next.estado);
 const esperando=items.some(i=>i.estado==='pendiente'||(i.medio==='breb'&&i.estado==='creado'));
 async function run(action){
  if(busyRef.current)return;busyRef.current=true;const runId=++sequence.current;setBusy(true);setErr('');
  try{
   let form;
   if(action==='subir_breb'){
    if(!file||!validQuote||method!=='breb')throw Error('Elige una imagen ficticia y revisa el importe.');
    const blob=await comprimirWebp(file);form=new FormData();form.append('token',token);form.append('finalidad',quote.finalidad);form.append('total_cobro_cop',String(quote.total_cobro_cop));form.append('archivo',blob,'comprobante.webp');
   }
   const d=await request(action,quote,form);
   if(mounted.current&&runId===sequence.current){setData(d);if(action==='subir_breb'){setFile(null);if(input.current)input.current.value='';}}
  }catch(e){if(mounted.current&&runId===sequence.current)setErr(e.message)}finally{if(mounted.current&&runId===sequence.current){busyRef.current=false;setBusy(false)}}
 }
 // Consultar sólo registros de prueba, no crear cobros ni llamar repetidamente al proveedor.
 useEffect(()=>{
  if(!esperando)return;
  let checking=false,active=true;const start=Date.now();
  async function update(){
   if(!active||checking||busyRef.current||document.visibilityState!=='visible'||Date.now()-start>30*60*1000)return;
   checking=true;const seq=++sequence.current;
   try{const d=await request('consultar');if(active&&mounted.current&&seq===sequence.current&&!busyRef.current){setData(d);setErr('')}}catch(e){if(active&&mounted.current&&seq===sequence.current&&!busyRef.current)setErr(e.message)}finally{checking=false}
  }
  const timer=setInterval(update,15000);document.addEventListener('visibilitychange',update);window.addEventListener('focus',update);
  return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update)};
 },[esperando]);
 function elegir(medio){setSelection({fase:data.cotizacion.finalidad,medio});setFile(null);setCopied(false);setErr('');}
 return <main className="pay"><div className="pay-brand">ajá<span>STUDIO</span></div><section className="pay-card"><div className="pay-test">AMBIENTE DE PRUEBA</div>
  <h1>Mi pedido</h1><p className="pay-intro">Simulación de pago de tu creación personalizada. No transfieras dinero, uses tarjetas reales ni subas comprobantes bancarios reales.</p>
  {data&&<><div className="pay-ref">Referencia <strong>{data.referencia}</strong></div><div className="pay-amount"><span>Total del pedido (sin cargo por medio de pago)</span><strong>{money(data.total_cop)}</strong></div>
   <dl><div><dt>Abonado al pedido</dt><dd>{money(data.pagado_cop)}</dd></div><div><dt>Saldo del pedido</dt><dd>{money(data.saldo_cop)}</dd></div>{data.recargo_pagado_cop>0&&<><div><dt>Cargos pagados</dt><dd>{money(data.recargo_pagado_cop)}</dd></div><div><dt>Total cobrado en pruebas</dt><dd>{money(data.total_cobrado_cop)}</dd></div></>}</dl>
   <div className="pay-progress" role="progressbar" aria-valuenow={Math.round(data.pagado_cop*100/data.total_cop)} aria-valuemin="0" aria-valuemax="100"><i style={{width:(100*data.pagado_cop/data.total_cop)+'%'}}/></div>
   {items.length>0&&<ul className="pay-list">{items.map(i=><li key={i.finalidad}><div><strong>{labels[i.finalidad]} · {medios[i.medio]||'Mercado Pago'}</strong><small>{i.medio==='breb'&&i.estado==='pendiente'?'Pendiente de verificar':states[i.estado]||i.estado}{i.webhook_en?' · notificación recibida':''}</small></div><div className="pay-history-amount"><b>{money(i.total_cobro_cop??i.monto_cop)}</b>{i.recargo_cop>0&&<small>Incluye {money(i.recargo_cop)} de cargo</small>}</div></li>)}</ul>}
   {!finished&&!blocked&&options&&<fieldset className="pay-methods"><legend>¿Cómo quieres pagar {labels[data.cotizacion.finalidad].toLowerCase()}?</legend>
    {['breb','mercadopago'].map(m=><label className={'pay-method '+(quote?.medio===m?'chosen':'')} key={m}><input type="radio" name="medio" value={m} checked={quote?.medio===m} onChange={()=>elegir(m)} disabled={busy}/><span><strong>{medios[m]}</strong><small>{m==='breb'?'Transferencia por llave · sin recargo':'Pago con tarjeta · '+(rate.toLocaleString('es-CO'))+' % de cargo'}</small></span><b>{money(options[m].total_cobro_cop)}</b></label>)}
   </fieldset>}
   {!finished&&!blocked&&validQuote&&<section className="pay-checkout-summary" aria-label="Resumen antes de pagar">
    <h2>{method==='mercadopago'?'Mercado Pago · Pago con tarjeta':'Bre-B'}</h2><dl><div><dt>{labels[quote.finalidad]}</dt><dd>{money(quote.monto_cop)}</dd></div><div><dt>Cargo por medio de pago ({method==='breb'?0:rate.toLocaleString('es-CO')} %)</dt><dd>{money(quote.recargo_cop)}</dd></div><div className="pay-total-now"><dt>Total a pagar ahora</dt><dd>{money(quote.total_cobro_cop)}</dd></div></dl>
    {method==='mercadopago'?<p className="pay-small">El cargo se aplica solamente a este pago; no aumenta el saldo del pedido.</p>:!reviewing&&<><p className="pay-small">Llave ficticia. No la uses en tu banco.</p><div className="pay-copy"><code>LLAVE-DE-PRUEBA</code><button type="button" className="pay-secondary" onClick={async()=>{try{await navigator.clipboard.writeText('LLAVE-DE-PRUEBA');setCopied(true)}catch{setCopied(false)}}}>{copied?'Copiada ✓':'Copiar llave de prueba'}</button></div>
      <form className="pay-proof" onSubmit={e=>{e.preventDefault();run('subir_breb')}}><label htmlFor="comprobante">Comprobante ficticio (JPG, PNG o WebP)</label><input ref={input} id="comprobante" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)}/><button className="pay-button" disabled={!file||busy}>{busy?'Procesando…':'Enviar comprobante de prueba'}</button></form></>}
   </section>}
   {!finished&&!blocked&&!options&&!validQuote&&<p className="pay-warning">Actualiza la integración para mostrar el importe final antes de continuar.</p>}
   {finished?<div className="pay-success">¡Simulación completada! Los abonos comparten un único saldo. No se registró dinero real en Ajá Studio.</div>:blocked?<p className="pay-warning">Esta simulación necesita revisión. Genera otro enlace de prueba desde tu panel.</p>:reviewing?<p className="pay-warning">Tu comprobante está pendiente de revisión. No prepares otro pago para esta etapa; el saldo se actualiza cuando Ajá Studio confirma el ingreso simulado.</p>:canPay&&validQuote&&method==='mercadopago'?<button disabled={busy} className="pay-button" onClick={()=>run('pagar')}>{busy?'Procesando…':next?.estado==='creado'?'Reintentar creación':data.plan_pago==='completo'?'Preparar pago completo':data.pagado_cop===0?'Preparar anticipo':'Preparar saldo restante'}</button>:link&&validQuote&&method==='mercadopago'?<><a className="pay-button" href={link} target="_blank" rel="noopener noreferrer">Pagar {money(quote.total_cobro_cop)} en Mercado Pago de prueba ↗</a><p className="pay-small">Se abrirá en otra pestaña. Al volver, comprobaremos las notificaciones.</p></>:null}
   {items.some(i=>i.medio!=='breb')&&<button className="pay-secondary" disabled={busy} onClick={()=>run('verificar')}>{busy?'Consultando…':'Consultar resultado en Mercado Pago'}</button>}
   {data.mixto&&<button className="pay-secondary" disabled={busy} onClick={()=>run('consultar')}>{busy?'Consultando…':'Actualizar estado'}</button>}
  </>}
  {busy&&!data&&<p role="status">Cargando tu simulación…</p>}
  {err&&<p className="pay-warning" role="alert">{err}</p>}
  {!data&&!busy&&<button className="pay-secondary" onClick={()=>run('consultar')}>Volver a intentar</button>}
 </section></main>
}
createRoot(document.getElementById('root')).render(<App/>);
