import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase,DEMO} from './cliente';
import {pesos} from './NuevoPedido';
const labels={invitada:'Invitación sin usar',cargando:'Faltan fotografías',recibida:'Por revisar',registrada:'Registrada en taller',descartando:'Limpieza pendiente'};
async function invoke(body){
 const {data,error}=await supabase.functions.invoke('aja-solicitud-web',{body});
 if(error){let msg;try{msg=(await error.context.json()).error}catch{msg=null}throw Error(msg||'Verifica que aja-solicitud-web esté desplegada.');}return data;
}
function Solicitud({s,cargar,onRegistered}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[msg,setMsg]=useState(''),[photos,setPhotos]=useState({}),[responsable,setResponsable]=useState(''),[confirm,setConfirm]=useState(false);
 async function ver(id){setError('');try{const d=await invoke({accion:'ver_foto',id});if(!d?.url)throw Error('No se encontró la foto.');setPhotos(v=>({...v,[id]:d.url}))}catch(e){setError(e.message)}}
 async function registrar(){
  if(!confirm||busy||!window.confirm('Esto crea un pedido REAL pendiente de pago y encola su registro en Sheets. ¿Confirmas que es un encargo auténtico?'))return;
  setBusy(true);setError('');try{const {data,error}=await supabase.rpc('aja_admin_solicitud_web_registrar',{p_id:s.id,p_confirmar:true,p_responsable:responsable||null});if(error)throw Error(error.message);setMsg('Pedido '+data.referencia+' registrado. Abonado: $0.');await cargar();await onRegistered?.()}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function descartar(){
  if(busy||!window.confirm('¿Descartar esta solicitud y eliminar únicamente sus fotografías privadas y datos? Los pedidos existentes no se modifican.'))return;
  setBusy(true);setError('');try{await invoke({accion:'descartar',id:s.id,confirmar:true});await cargar()}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 const c=s.cotizacion,d=s.datos;
 return <details className="t-panel" style={{marginTop:12}}><summary><strong>{s.referencia}</strong> · {labels[s.estado]||s.estado}{c?' · '+pesos(c.total_cop):''}{s.referencia_pedido?' · '+s.referencia_pedido:''}</summary>
 {s.estado==='registrada'?<p className="t-note">Busca {s.referencia_pedido} en Pedidos. Las fotos están vinculadas al pedido. Los pagos se registran de manera independiente.</p>:s.estado==='invitada'?<p className="t-note">Todavía no se ha enviado un encargo. El enlace privado vence {new Date(s.expira_en).toLocaleString('es-CO')}.</p>:null}
 {c&&d&&<><div className="t-grid2" style={{margin:'12px 0'}}><div><strong>{d.nombre}</strong><p>{d.celular}{d.email?' · '+d.email:''}</p><p>{d.direccion}{d.barrio?' · '+d.barrio:''} · {c.municipio}, {c.departamento}</p><p>Fecha deseada: {d.fecha||'Por acordar'}</p><p className="t-note">{d.documento_envio?'Documento de envío recibido. Podrás consultarlo en el detalle del pedido.':'Documento de envío pendiente; puedes completarlo después en el taller.'}</p><small>Fecha y cobertura por confirmar. Preferencia: {s.plan_pago==='anticipo'?'Anticipo del 50 %':'Pago completo'}.</small></div><div><p>Productos: {pesos(c.subtotal_cop)}</p><p>Descuento: {pesos(c.descuento_cop)}</p><p>Envío · Zona {c.zona}: {pesos(c.envio_cop)}</p><strong>Total: {pesos(c.total_cop)}</strong><p>Pagado: $0</p></div></div>
 {c.productos.map((p,i)=>{const det=d.detalles[i];return <section className="t-producto" key={i}><h3>{p.subcategoria||'Personalizada'} · {p.medida_cm} cm · Cant. {p.cantidad}</h3><p>{p.sellado} · {p.base?'Con base':'Sin base'}{p.figura_llavero?' · Figura llavero '+det.herraje+' / '+det.forma:''}{p.mascota?' · Mascotica adicional':''}</p>{det.descripcion&&<p>{det.descripcion}</p>}{det.regalo&&<p>Regalo para {det.para}: {det.mensaje}</p>}
 {det.accesorios.map((a,j)=><p key={j}>Accesorio {j+1}: {a.nombre} · {a.cordon} · {a.cinta} · {a.letras} · {a.herraje} {a.forma}</p>)}
 <div className="t-photos-grid">{s.fotos.filter(f=>f.posicion===i+1).map(f=><div className="t-photo-tile" key={f.id}>{f.estado==='lista'?photos[f.id]?<><img src={photos[f.id]} alt={'Referencia '+f.numero}/><button className="t-text" type="button" onClick={()=>ver(f.id)}>Renovar foto</button></>:<button className="t-outline" type="button" onClick={()=>ver(f.id)}>Ver referencia {f.numero}</button>:<small>Foto {f.numero} pendiente</small>}</div>)}</div></section>})}</>}
 {s.estado==='recibida'&&<div className="t-form"><label>Responsable<select value={responsable} onChange={e=>setResponsable(e.target.value)}><option value="">Sin asignar</option><option value="sergio">Sergio</option><option value="alejandra">Alejandra</option></select></label><label className="t-check"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> Confirmé que es un pedido real. Revisé contacto, dirección, precio y fecha. No estoy registrando dinero recibido.</label><button type="button" className="t-primary" disabled={busy||!confirm} onClick={registrar}>Registrar pedido en el taller</button></div>}
 {s.estado!=='registrada'&&<button type="button" className="t-outline" disabled={busy} onClick={descartar}>{s.estado==='descartando'?'Reintentar limpieza':'Descartar solicitud y fotos'}</button>}
 {msg&&<p className="t-toast">{msg}</p>}{error&&<p className="t-alert" role="alert">{error}</p>}</details>
}
export default function SolicitudesWeb({onRegistered}){
 const [list,setList]=useState([]),[error,setError]=useState(''),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);const active=useRef(false),lock=useRef(false);
 const cargar=useCallback(async()=>{if(DEMO||lock.current)return;lock.current=true;try{const {data,error}=await supabase.rpc('aja_admin_solicitudes_web_listar');if(error)throw Error(error.message);if(active.current)setList(data||[])}catch(e){if(active.current)setError('No se pudo leer la bandeja. Comprueba la nueva migración.')}finally{lock.current=false}},[]);
 useEffect(()=>{active.current=true;cargar();const t=setInterval(()=>{if(document.visibilityState==='visible')cargar()},20000);return()=>{active.current=false;clearInterval(t)}},[cargar]);
 async function invitar(){setBusy(true);setError('');setCopied(false);try{const d=await invoke({accion:'invitar'});if(!/^[0-9a-f]{64}$/.test(d.token||''))throw Error('Enlace inválido.');setUrl(new URL('./?solicitud=privada#token='+d.token,location.href).href);await cargar()}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <section className="t-panel"><h2>Solicitudes desde la web</h2><p className="t-note">Recepción privada antes del cobro. Las fotos quedan en Cloudinary y los detalles en Supabase. Registrar un pedido exige tu confirmación; sólo entonces se encola para Sheets. No mezcles pruebas de pago con encargos reales.</p>
 {!DEMO&&<button className="t-primary" type="button" disabled={busy} onClick={invitar}>{busy?'Generando…':'Generar enlace privado de solicitud'}</button>}
 {url&&<div className="t-form" style={{marginTop:12}}><label>Invitación de un solo encargo (24 horas)<input readOnly value={url} onFocus={e=>e.target.select()}/></label><button type="button" className="t-outline" onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopied(true)}catch{setError('Copia el enlace manualmente.')}}}>{copied?'Copiado ✓':'Copiar enlace'}</button><a className="t-text" href={url} target="_blank" rel="noopener noreferrer">Abrir solicitud privada ↗</a></div>}
 <button className="t-outline" type="button" style={{margin:'12px 0'}} onClick={()=>{setError('');cargar()}}>Actualizar solicitudes</button>
 {!list.length&&<p className="t-note">Todavía no hay solicitudes web.</p>}{list.map(s=><Solicitud key={s.id} s={s} cargar={cargar} onRegistered={onRegistered}/>)}
 {error&&<p className="t-alert" role="alert">{error}</p>}</section>
}
