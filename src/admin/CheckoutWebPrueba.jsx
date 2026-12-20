import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase,DEMO} from './cliente';
import {Revision} from './BrebPrueba';
import {pesos} from './NuevoPedido';
async function invocar(body){
 const {data,error}=await supabase.functions.invoke('aja-mp-prueba',{body});
 if(error){let msg;try{msg=(await error.context.json()).error}catch{msg=null}throw Error(msg||'Verifica la función aja-mp-prueba y la migración del cotizador.');}
 if(data?.modo!=='prueba')throw Error('Respuesta inválida.');
 return data;
}
export default function CheckoutWebPrueba(){
 const [items,setItems]=useState([]),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const active=useRef(false),lock=useRef(false);
 const cargar=useCallback(async()=>{
  if(DEMO||lock.current)return;
  lock.current=true;
  try{const {data,error}=await supabase.rpc('aja_admin_checkout_prueba_listar');if(error)throw Error(error.message);if(active.current)setItems(data||[]);}
  catch(e){if(active.current)setError('No se pudieron leer los pedidos web de prueba. Verifica la nueva migración.');}
  finally{lock.current=false}
 },[]);
 useEffect(()=>{active.current=true;cargar();const t=setInterval(()=>{if(document.visibilityState==='visible')cargar()},15000);return()=>{active.current=false;clearInterval(t)}},[cargar]);
 async function invitar(){
  setBusy(true);setError('');setCopied(false);
  try{const d=await invocar({accion:'checkout_invitar'});if(!/^[a-f0-9]{64}$/.test(d.token||''))throw Error('Invitación inválida.');setUrl(new URL('./?checkout=prueba#token='+d.token,location.href).href)}
  catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function verificar(id){setBusy(true);setError('');try{await invocar({accion:'checkout_verificar_admin',checkout_id:id});await cargar()}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <section className="t-panel" style={{margin:'16px 0'}}><h2>Pedidos desde la web · pruebas</h2><p className="t-note">Genera un enlace privado para probar el cotizador completo con precios de Supabase y pago de prueba. No modifica clientes, pedidos reales, producción ni Sheets.</p>
 {!DEMO&&<button className="t-primary" type="button" disabled={busy} onClick={invitar}>{busy?'Procesando…':'Generar enlace del cotizador'}</button>}
 {url&&<div className="t-form" style={{marginTop:12}}><label>Invitación privada (24 horas, un pedido)<input readOnly value={url} onFocus={e=>e.target.select()}/></label><button className="t-outline" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopied(true)}catch{setError('Copia el enlace manualmente.')}}}>{copied?'Copiado ✓':'Copiar enlace'}</button><a className="t-text" href={url} target="_blank" rel="noopener noreferrer">Abrir cotizador de prueba ↗</a></div>}
 <div style={{marginTop:16}}><button className="t-outline" type="button" onClick={()=>{setError('');cargar()}}>Actualizar pedidos web</button></div>
 {!items.length&&<p className="t-note">Todavía no hay pedidos web de prueba.</p>}
 {items.map(w=><details className="t-panel" key={w.id} style={{marginTop:12}}><summary><strong>{w.referencia}</strong> · {w.cotizacion.municipio} · {pesos(w.cotizacion.total_cop)} · {w.pagado_cop===w.cotizacion.total_cop?'Pagado en pruebas':'Pendiente'}</summary>
  <div className="t-mp-summary-totals"><div><span>Productos</span><b>{pesos(w.cotizacion.subtotal_cop)}</b></div><div><span>Descuento</span><b>{pesos(w.cotizacion.descuento_cop)}</b></div><div><span>Envío · Zona {w.cotizacion.zona}</span><b>{pesos(w.cotizacion.envio_cop)}</b></div><div><span>Abonado de prueba</span><b>{pesos(w.pagado_cop)}</b></div><div><span>Saldo simulado</span><b>{pesos(w.cotizacion.total_cop-w.pagado_cop)}</b></div></div>
  <p className="t-note">{w.plan_pago==='anticipo'?'Anticipo y saldo':'Pago completo'} · {w.cotizacion.departamento} · {w.cotizacion.area==='rural'?'Entrega rural':'Casco urbano'}</p>
  {w.cotizacion.productos.map((p,i)=><div className="t-block-row" key={i}><span>{p.subcategoria||'Personalizada'} · {p.medida_cm} cm · Cant. {p.cantidad}<small>{p.accesorios} accesorios · {p.mascota?'Con mascotica · ':''}{p.figura_llavero?'Figura como llavero · ':''}{p.sellado}</small></span><b>{pesos(p.precio_figura_cop+p.precio_mascota_cop+p.precio_accesorios_cop)}</b></div>)}
  {!w.intentos.length&&<p className="t-note">Aún no ha iniciado un pago.</p>}
  {w.intentos.map(i=>i.medio==='breb'?<Revision key={i.id} i={i} onChange={cargar} mixto/>:<div className="t-mp-test-row" key={i.id}><div><b>Mercado Pago · {i.finalidad} · {pesos(i.monto_cop)}</b><small>Cargo de tarjeta: {pesos(i.recargo_cop)}</small></div><span className={'t-mp-status '+(i.estado==='aprobado'?'ok':'')}>{i.estado}</span></div>)}
  {w.intentos.some(i=>i.medio==='mercadopago')&&<button type="button" className="t-outline" disabled={busy} onClick={()=>verificar(w.id)}>Consultar resultado en Mercado Pago</button>}
 </details>)}
 {error&&<p role="alert" className="t-alert">{error}</p>}</section>;
}
