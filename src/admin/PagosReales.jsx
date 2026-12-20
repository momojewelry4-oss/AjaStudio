import {useEffect,useState} from 'react';
import {supabase,DEMO} from './cliente';
import {pesos} from './NuevoPedido';
const fase={anticipo:'Anticipo',completo:'Completo',saldo:'Saldo'};
async function invoke(body){
 const {data,error}=await supabase.functions.invoke('aja-pago-real',{body});
 if(error){let m;try{m=(await error.context.json()).error}catch{/* fallo de red */}throw Error(m||'No se pudo conectar con aja-pago-real. Verifica el despliegue.')}
 return data;
}
export default function PagosReales({pedido,onChange}){
 const [d,setD]=useState(null),[link,setLink]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[checks,setChecks]=useState({}),[refs,setRefs]=useState({}),[orders,setOrders]=useState({}),[proofs,setProofs]=useState({}),[diagnostico,setDiagnostico]=useState(null);
 const call=(accion,p={})=>invoke({accion,pedido_id:pedido.id,...p});
 async function run(fn){setBusy(true);setError('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function load(){setD(await call('estado_admin'))}
 useEffect(()=>{if(!DEMO)run(load)},[pedido.id]);
 const reload=async()=>{await load();await onChange?.()};
 async function review(i,approve){
  if(!checks[i.id]||(approve&&!refs[i.id]?.trim()))return;
  if(!window.confirm(approve?'¿Confirmas que el importe exacto ingresó a tu banco y la referencia es correcta?':'¿Confirmas que NO ingresó dinero por este intento?'))return;
  await run(async()=>{const {error:e}=await supabase.rpc('aja_admin_portal_breb_revisar',{p_id:i.id,p_aprobar:approve,p_verificado:true,p_referencia:refs[i.id]||''});if(e)throw Error('No se pudo conciliar: '+e.message);await reload()});
 }
 async function proof(i){await run(async()=>{const {data,error:e}=await supabase.functions.invoke('aja-media',{body:{accion:'ver',media_id:i.comprobante_id}});if(e||!data?.url)throw Error('No se pudo abrir el comprobante');setProofs(p=>({...p,[i.id]:data.url}))})}
 return <section className="t-panel" style={{margin:'16px 0'}}><h3>Pagos reales del pedido</h3><p className="t-note">Los abonos confirmados se registran en el saldo del taller. El cliente utiliza el mismo enlace para la segunda cuota cuando esté habilitada.</p>
 {DEMO?<p className="t-note">Solo disponible conectado a Supabase.</p>:<>
 {d&&<><p className="t-note"><b>{d.habilitado?'Cobros habilitados':'Cobros desactivados · instalación segura'}</b> · Mercado Pago: {d.mp_listo?'secrets presentes':'configuración pendiente'} · Bre-B: {d.breb_listo?'llave registrada':'llave pendiente'}</p><p>Saldo: <b>{pesos(d.importe.saldo_cop||0)}</b> · Recargo MP configurado: {d.recargo_bps/100}%</p>
 <button type="button" className="t-outline t-wide" disabled={busy} onClick={()=>run(async()=>setDiagnostico(await call('comprobar_conexion')))}>Comprobar conexión de Mercado Pago</button>
 {diagnostico&&<div className="t-panel" aria-live="polite" style={{margin:'10px 0'}}><b>Comprobación de solo lectura</b><p>Access Token aceptado: {diagnostico.token_aceptado?'Sí':'No'}<br/>Cuenta Colombia: {diagnostico.pais_colombia?'Sí':'No'}<br/>Cuenta de prueba detectada: {diagnostico.cuenta_prueba_detectada?'Sí':'No'}<br/>API de medios de pago: {diagnostico.api_medios_ok?'Disponible':'Sin verificar'}<br/>Tarjetas activas: {diagnostico.tarjetas_disponibles?'Sí':'Sin verificar'}<br/>Firma de notificaciones guardada: {diagnostico.webhook_configurado?'Sí':'No'}<br/>Cobros: {diagnostico.cobros_habilitados?'Habilitados':'Desactivados'}</p><p className="t-note">{diagnostico.detalle} La firma se comprueba con un evento real; esta consulta no valida todo el flujo de pago.</p></div>}
 {d.intentos.map(i=><div key={i.id} className="t-mp-test-row" style={{display:'block'}}><b>{fase[i.finalidad]} · {i.medio==='breb'?'Bre-B':'Mercado Pago'} · {pesos(i.monto_cop)}</b><p className="t-note">{i.estado} · Cargo: {pesos(i.recargo_cop)} · Total: {pesos(Number(i.monto_cop)+Number(i.recargo_cop))}</p>
 {i.medio==='mercadopago'&&(i.referencia_proveedor?<><small>Orden: {i.referencia_proveedor}</small><button type="button" className="t-outline t-wide" disabled={busy} onClick={()=>run(async()=>{setD(await call('verificar_admin',{pago_id:i.id}));await onChange?.()})}>Consultar resultado real</button></>:<><small>Sin ID del proveedor. No generes otro cobro hasta conciliar.</small><input placeholder="ID de orden en Mercado Pago" value={orders[i.id]||''} onChange={e=>setOrders({...orders,[i.id]:e.target.value})}/><button className="t-outline" disabled={busy||!orders[i.id]} onClick={()=>run(async()=>{setD(await call('vincular_orden',{pago_id:i.id,orden:orders[i.id]}));await onChange?.()})}>Verificar y vincular orden existente</button></>)}
 {i.medio==='breb'&&['creado','pendiente'].includes(i.estado)&&<div style={{display:'grid',gap:9}}>{i.comprobante_id&&<button className="t-outline" disabled={busy} onClick={()=>proof(i)}>Obtener comprobante privado</button>}{proofs[i.id]&&<a href={proofs[i.id]} target="_blank" rel="noopener noreferrer">Abrir comprobante (enlace temporal)</a>}<label><input type="checkbox" checked={!!checks[i.id]} onChange={e=>setChecks({...checks,[i.id]:e.target.checked})}/> Revisé los movimientos reales del banco.</label><input placeholder="Referencia bancaria (para aprobar)" value={refs[i.id]||''} onChange={e=>setRefs({...refs,[i.id]:e.target.value})}/><button className="t-primary" disabled={busy||!i.comprobante_id||!checks[i.id]||!refs[i.id]} onClick={()=>review(i,true)}>Confirmar transferencia recibida</button><button className="t-outline" disabled={busy||!checks[i.id]} onClick={()=>review(i,false)}>Cerrar intento sin ingreso</button></div>}
 </div>)}</>}
 <button type="button" className="t-primary" disabled={busy||!!pedido.eliminado_taller_en||!pedido.total_cop||pedido.por_cotizar||pedido.estado==='cancelada'} onClick={()=>run(async()=>{const r=await call('generar_enlace');setLink(new URL('pago.html#token='+r.token,location.href).href)})}>Generar enlace privado del pedido</button>
 {link&&<div style={{display:'grid',gap:8,marginTop:10}}><input readOnly value={link} onFocus={e=>e.target.select()}/><button className="t-outline" onClick={()=>navigator.clipboard.writeText(link).catch(()=>setError('Selecciona y copia el enlace manualmente.'))}>Copiar enlace</button><a href={link} target="_blank" rel="noopener noreferrer">Abrir enlace del cliente</a><small>Válido 180 días. Solo para este cliente. No es un enlace público.</small></div>}
 <button type="button" className="t-outline t-wide" disabled={busy} onClick={()=>run(reload)}>Actualizar pagos</button>
 </>}{error&&<p className="t-alert" role="alert">{error}</p>}</section>
}
