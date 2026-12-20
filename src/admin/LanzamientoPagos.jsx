import {useEffect,useState} from 'react';
import {supabase,DEMO} from './cliente';
import {pesos} from './NuevoPedido';
async function call(body){
 const {data,error}=await supabase.functions.invoke('aja-pago-real',{body});
 if(error){let m;try{m=(await error.context.json()).error}catch{/* sin respuesta JSON */}throw Error(m||'No se pudo conectar. Comprueba el SQL y ambas funciones.')}
 return data;
}
const modeLabel={cerrado:'Pausado',piloto:'Piloto · solo un pedido',operativo:'Operativo · enlaces privados'};
export default function LanzamientoPagos({pedidos}){
 const [estado,setEstado]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[diag,setDiag]=useState(null),[msg,setMsg]=useState('');
 const [info,setInfo]=useState({responsable:'',nit:'',direccion:'',correo:'',condiciones:'',privacidad:''}),[publicarInfo,setPublicarInfo]=useState(false);
 const [mp,setMp]=useState(true),[breb,setBreb]=useState(true),[rate,setRate]=useState(500),[feeOK,setFeeOK]=useState(false),[bankOK,setBankOK]=useState(false),[pedido,setPedido]=useState(''),[privacidad,setPrivacidad]=useState(false);
 const elegibles=pedidos.filter(p=>!p.por_cotizar&&Number(p.total_cop)>0&&Number(p.total_cop)<=20000&&!['enviada','entregada','cancelada'].includes(p.estado));
 async function run(fn){if(busy)return;setBusy(true);setError('');setMsg('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function load(r=rate){setEstado(await call({accion:'lanzamiento_estado',recargo_bps:r}))}
 useEffect(()=>{if(!DEMO)run(async()=>{const d=await call({accion:'lanzamiento_estado'});setEstado(d);if(d.info_comercial)setInfo(d.info_comercial);setRate(d.recargo_bps);setPedido(d.pedido_piloto||'');if(d.modo!=='cerrado'){setMp(d.mercado_pago);setBreb(d.breb)}})},[]);
 function cambiarRate(v){setRate(v);setFeeOK(false);if(!DEMO)run(()=>load(v))}
 const evidence=estado?.tarifa_evidencia===rate?estado.evidencia:null;
 const complete=(!mp||evidence?.mp)&&(!breb||evidence?.breb);
 const valid=(mp||breb)&&(!mp||rate===0||feeOK)&&(!breb||bankOK);
 async function cambiar(modo){
  const confirmacion=modo==='cerrado'?'PAUSAR':modo==='piloto'?'PILOTO':'ACTIVAR';
  const texto=modo==='cerrado'?'Pausar nuevos cobros. Los enlaces externos ya creados podrían seguir recibiendo dinero; sus pagos se seguirán conciliando.':modo==='piloto'?'Habilitar cobros de dinero REAL solo para el pedido seleccionado, con total máximo $20.000 COP. No utilices datos ni tarjetas de prueba.':'Habilitar cobros reales para pedidos confirmados y sus enlaces privados. ¿Verificaste los resultados de los pilotos, condiciones y seguridad?';
  if(!window.confirm(texto))return;
  await run(async()=>{setEstado(await call({accion:'lanzamiento_configurar',modo,pedido_piloto:pedido,mercado_pago:mp,breb,recargo_bps:rate,recargo_confirmado:feeOK,breb_confirmado:bankOK,confirmacion}));setMsg(modo==='cerrado'?'Nuevos cobros pausados.':'Configuración guardada.');})
 }
 async function publicar(activar){
  if(activar&&!window.confirm('¿Confirmas que el aviso de privacidad, información del responsable y condiciones están completos, y que Turnstile está configurado para tu dominio?'))return;
  await run(async()=>{setEstado(await call({accion:'lanzamiento_publica',activar,privacidad_confirmada:privacidad,recargo_bps:rate}));setMsg(activar?'Recepción pública abierta; todo pedido requiere aprobación del taller.':'No se emitirán nuevos enlaces públicos.');})
 }
 return <section className="t-panel" style={{margin:'16px 0',display:'grid',gap:12}}><h2>Puesta en marcha · Pagos y solicitudes</h2>
 {DEMO?<p className="t-note">Conecta Supabase para administrar la puesta en marcha.</p>:<>
 <div className="t-note"><b>Estado de cobros:</b> {modeLabel[estado?.modo]||'Consultando…'}<br/><b>Solicitudes públicas:</b> {estado?.solicitudes_publicas?'Abiertas':'Pausadas'} · Turnstile: {estado?.turnstile_listo?'claves guardadas':'pendiente'}</div>
 <button type="button" className="t-outline" disabled={busy} onClick={()=>run(async()=>setDiag(await call({accion:'comprobar_conexion'})))}>Verificar conexión de Mercado Pago</button>
 {diag&&<div className="t-note" role="status">Token aceptado: {diag.token_aceptado?'Sí':'No'} · Colombia: {diag.pais_colombia?'Sí':'No'} · Tarjetas: {diag.tarjetas_disponibles?'Sí':'No'} · Firma guardada: {diag.webhook_configurado?'Sí':'No'} · Cuenta de prueba detectada: {diag.cuenta_prueba_detectada?'Sí':'No'}<p>{diag.detalle}</p></div>}
 <fieldset className="t-form" style={{border:'1px solid #dbcac1',padding:14,borderRadius:10}}><legend>Información comercial y políticas</legend>
 <p className="t-note">Se mostrará públicamente en la tienda y antes de pagar. No escribas datos sensibles innecesarios. Completa con tus datos comerciales vigentes. Revisa los textos con quien gestione tus asuntos legales.</p>
 {[[ 'responsable','Nombre legal o razón social'],['nit','Identificación comercial / NIT'],['direccion','Dirección comercial de atención'],['correo','Correo de contacto']].map(([k,label])=><label key={k}>{label}<input maxLength={350} type={k==='correo'?'email':'text'} value={info[k]} onChange={e=>{setInfo({...info,[k]:e.target.value});setPublicarInfo(false)}}/></label>)}
 {[[ 'condiciones','Condiciones: fabricación y personalización, fechas, entrega, envío, precio total, garantías, cancelaciones, retracto y devoluciones'],['privacidad','Política de datos: responsable y contacto, finalidades, proveedores, derechos del titular, conservación y cómo ejercerlos']].map(([k,label])=><label key={k}>{label}<textarea rows={5} maxLength={9000} value={info[k]} onChange={e=>{setInfo({...info,[k]:e.target.value});setPublicarInfo(false)}}/></label>)}
 <label><input type="checkbox" checked={publicarInfo} onChange={e=>setPublicarInfo(e.target.checked)}/> Revisé estos datos y autorizo su publicación como información del comercio.</label>
 <button className="t-primary" type="button" disabled={busy||!publicarInfo} onClick={()=>run(async()=>{setEstado(await call({accion:'lanzamiento_info',info,confirmar_publicacion:true,recargo_bps:rate}));setMsg('Información comercial guardada.');setPublicarInfo(false)})}>Guardar información comercial</button>
 </fieldset>
 <fieldset className="t-form" style={{border:'1px solid #dbcac1',padding:14,borderRadius:10}}><legend>Medios de pago</legend>
 <label><input type="checkbox" checked={mp} onChange={e=>setMp(e.target.checked)}/> Mercado Pago · tarjetas y opciones disponibles</label>
 <label><input type="checkbox" checked={breb} onChange={e=>setBreb(e.target.checked)}/> Bre-B · transferencia por llave</label>
 <label>Cargo Mercado Pago (no se descuenta del saldo)<select value={rate} disabled={busy} onChange={e=>cambiarRate(Number(e.target.value))}><option value={500}>5 %</option><option value={0}>0 % · sin recargo</option></select></label>
 {mp&&rate===500&&<label><input type="checkbox" checked={feeOK} onChange={e=>setFeeOK(e.target.checked)}/> Confirmé con Mercado Pago y las condiciones aplicables que puedo cobrar este cargo, y lo informo antes de pagar.</label>}
 {breb&&<label><input type="checkbox" checked={bankOK} onChange={e=>setBankOK(e.target.checked)}/> Verifiqué en mi banco la llave y el titular configurados en Bre-B.</label>}
 <p className="t-note">Evidencia piloto para el cargo seleccionado: Mercado Pago {evidence?.mp?'confirmado con notificación':'pendiente'} · Bre-B {evidence?.breb?'confirmado en banco':'pendiente'}.</p>
 <label>Pedido piloto (máximo {pesos(20000)})<select value={pedido} onChange={e=>setPedido(e.target.value)}><option value="">Selecciona un pedido pequeño</option>{elegibles.map(p=><option key={p.id} value={p.id}>{p.referencia} · {pesos(p.total_cop)}</option>)}</select></label>
 <small>Usa una compra legítima, de valor pequeño, sin pagos anteriores. Tras confirmar el piloto de un medio puedes seleccionar otro pedido para probar el segundo.</small>
 <button className="t-primary" type="button" disabled={busy||!estado?.info_comercial||!valid||!pedido} onClick={()=>cambiar('piloto')}>Habilitar un solo pedido piloto</button>
 <button className="t-primary" type="button" disabled={busy||!estado?.info_comercial||!valid||!complete} onClick={()=>cambiar('operativo')}>Activar cobros para pedidos confirmados</button>
 <button className="t-outline" type="button" disabled={busy||!estado} onClick={()=>cambiar('cerrado')}>Pausar nuevos cobros</button>
 <button className="t-outline" type="button" disabled={busy} onClick={()=>run(()=>load())}>Actualizar evidencia</button>
 </fieldset>
 <fieldset className="t-form" style={{border:'1px solid #dbcac1',padding:14,borderRadius:10}}><legend>Formulario público de la tienda</legend>
 <p className="t-note">Los visitantes podrán enviar solicitudes (sin cobro) tras una verificación anti-bots. El taller revisa y registra cada pedido; el cliente recibe su enlace de pago privado. Máximo 20 nuevas solicitudes públicas en 24 horas.</p>
 <label><input type="checkbox" checked={privacidad} onChange={e=>setPrivacidad(e.target.checked)}/> Revisé y publiqué el aviso completo de tratamiento de datos, información del responsable, precios y condiciones de compra, entrega y devolución que correspondan.</label>
 <button className="t-primary" type="button" disabled={busy||!estado?.info_comercial||!estado?.turnstile_listo||!privacidad} onClick={()=>publicar(true)}>Abrir recepción pública</button>
 <button className="t-outline" type="button" disabled={busy||!estado} onClick={()=>publicar(false)}>Pausar nuevas solicitudes</button>
 <small>Si está pausada, la tienda ofrece WhatsApp. Las invitaciones privadas existentes siguen funcionando.</small>
 </fieldset>
 {busy&&<p role="status">Consultando…</p>}{msg&&<p role="status">{msg}</p>}{error&&<p role="alert" className="t-alert">{error}</p>}</>}
 </section>
}
