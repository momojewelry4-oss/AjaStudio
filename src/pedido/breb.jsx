import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PROYECTO_URL,CLAVE_PUBLICABLE} from '../admin/config';
import {comprimirWebp} from '../comprimirWebp';
import './pedido.css';
const url=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim();
const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
const token=new URLSearchParams(location.hash.slice(1)).get('token')||'';
const money=n=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
const labels={anticipo:'Anticipo del 50%',saldo:'Saldo restante',completo:'Pago completo'};
const states={cargando:'Cargando comprobante',pendiente:'Pendiente de verificación',aprobado:'Aprobado (prueba)',rechazado:'Rechazado'};
async function request(form){
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Necesitas el enlace privado generado en Mi taller.');
 const r=await fetch(url+'/functions/v1/aja-breb-prueba',{method:'POST',headers:form?{apikey:key}:{apikey:key,'Content-Type':'application/json'},body:form||JSON.stringify({accion:'consultar',token}),cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json();if(!r.ok||d.modo!=='prueba')throw Error(d.error||'No se pudo consultar la prueba.');
 return d;
}
function App(){
 const [data,setData]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[file,setFile]=useState(null),[copied,setCopied]=useState(false);
 const lock=useRef(false),fileInput=useRef(null),alive=useRef(true);
 async function refresh(){
  if(lock.current)return;
  lock.current=true;setBusy(true);
  try{const d=await request();if(alive.current){setData(d);setError('')}}catch(e){if(alive.current)setError(e.message)}finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 useEffect(()=>{alive.current=true;refresh();const t=setInterval(()=>{if(document.visibilityState==='visible')refresh()},15000);return()=>{alive.current=false;clearInterval(t)}},[]);
 async function upload(e){
  e.preventDefault();if(lock.current||!file||!data?.cotizacion)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const blob=await comprimirWebp(file),f=new FormData();
   f.append('token',token);f.append('finalidad',data.cotizacion.finalidad);f.append('monto',String(data.cotizacion.monto_cop));f.append('archivo',blob,'comprobante.webp');
   const d=await request(f);
   if(alive.current){setData(d);setFile(null);if(fileInput.current)fileInput.current.value='';}
  }catch(e){if(alive.current)setError(e.message)}finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 const quote=data?.cotizacion;
 const finished=data&&data.saldo_cop===0;
 const rejected=data?.comprobantes?.some(i=>i.estado==='rechazado');
 const reviewing=data?.comprobantes?.some(i=>i.estado==='pendiente'||i.estado==='cargando');
 return <main className="pay"><div className="pay-brand">ajá<span>STUDIO</span></div><section className="pay-card"><div className="pay-test">AMBIENTE DE PRUEBA</div>
  <h1>Transferencia Bre-B</h1><p className="pay-intro">Simula un pago mediante llave Bre-B. No transfieras dinero ni cargues comprobantes bancarios reales.</p>
  {data&&<><div className="pay-ref">Referencia <strong>{data.referencia}</strong></div><div className="pay-amount"><span>Total del pedido simulado</span><strong>{money(data.total_cop)}</strong></div>
   <dl><div><dt>Abonado al pedido</dt><dd>{money(data.pagado_cop)}</dd></div><div><dt>Saldo simulado</dt><dd>{money(data.saldo_cop)}</dd></div></dl>
   <div className="pay-progress" role="progressbar" aria-valuenow={Math.round(100*data.pagado_cop/data.total_cop)} aria-valuemin="0" aria-valuemax="100"><i style={{width:100*data.pagado_cop/data.total_cop+'%'}}/></div>
   {!!data.comprobantes.length&&<ul className="pay-list">{data.comprobantes.map(i=><li key={i.finalidad}><div><strong>{labels[i.finalidad]}</strong><small>{states[i.estado]}</small></div><b>{money(i.monto_cop)}</b></li>)}</ul>}
   {finished?<p className="pay-success">Simulación completada. Saldo de prueba en cero. No se registró dinero real.</p>:rejected?<p className="pay-warning">El comprobante fue rechazado. Genera otro enlace de prueba desde Mi taller.</p>:reviewing?<p className="pay-warning">Tu comprobante está en revisión. Solo Ajá Studio puede confirmar el ingreso. El saldo no cambia antes de la aprobación.</p>:quote&&<section className="pay-checkout-summary">
    <h2>Bre-B</h2><dl><div><dt>{labels[quote.finalidad]}</dt><dd>{money(quote.monto_cop)}</dd></div><div><dt>Cargo por medio de pago</dt><dd>{money(0)}</dd></div><div className="pay-total-now"><dt>Total a transferir (simulado)</dt><dd>{money(quote.monto_cop)}</dd></div></dl>
    <p className="pay-small">Llave ficticia para esta prueba. No la uses en tu banco.</p>
    <div className="pay-copy"><code>LLAVE-DE-PRUEBA</code><button type="button" className="pay-secondary" onClick={async()=>{try{await navigator.clipboard.writeText('LLAVE-DE-PRUEBA');setCopied(true)}catch{setCopied(false)}}}>{copied?'Copiada ✓':'Copiar llave de prueba'}</button></div>
    <form className="pay-proof" onSubmit={upload}><label htmlFor="comprobante">Comprobante ficticio (JPG, PNG o WebP)</label><input id="comprobante" type="file" accept="image/jpeg,image/png,image/webp" ref={fileInput} disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)}/><button className="pay-button" disabled={!file||busy}>{busy?'Procesando…':'Enviar comprobante de prueba'}</button></form>
   </section>}
  </>}
  {error&&<p className="pay-warning" role="alert">{error}</p>}
  <button className="pay-secondary" disabled={busy} onClick={refresh}>{busy?'Consultando…':'Actualizar estado'}</button>
 </section></main>
}
createRoot(document.getElementById('root')).render(<App/>);
