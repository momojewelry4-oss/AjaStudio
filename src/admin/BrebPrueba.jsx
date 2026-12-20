import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase,DEMO} from './cliente';
import {pesos} from './NuevoPedido';
async function invoke(body){
 const {data,error}=await supabase.functions.invoke('aja-breb-prueba',{body});
 if(error){let msg;try{msg=(await error.context.json()).error}catch{msg=null}throw Error(msg||'Verifica que aja-breb-prueba esté desplegada.');}
 if(data?.modo!=='prueba')throw Error('Respuesta de prueba inválida.');
 return data;
}
export function ConfigBreb(){
 const [llave,setLlave]=useState(''),[titular,setTitular]=useState(''),[busy,setBusy]=useState(!DEMO),[ready,setReady]=useState(false),[error,setError]=useState(''),[msg,setMsg]=useState('');
 useEffect(()=>{if(DEMO)return;let active=true;invoke({accion:'config'}).then(d=>{if(active){setLlave(d.config?.llave||'');setTitular(d.config?.titular||'');setReady(true)}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)});return()=>{active=false}},[]);
 async function guardar(e){
  e.preventDefault();setBusy(true);setError('');setMsg('');
  try{await invoke({accion:'configurar',llave:llave.trim(),titular:titular.trim()});setMsg('Configuración privada guardada. Verifica en el banco antes de habilitar cobros.')}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <section className="t-panel" style={{margin:'16px 0'}}><h2>Bre-B</h2><p className="t-note">Guarda la llave receptora y el nombre del titular. No introduzcas contraseñas, PIN ni códigos de seguridad. La llave se muestra al cliente solo cuando el medio esté habilitado para su pedido. Verifica el titular en tu banco. Las pruebas usan una llave ficticia.</p>
 {DEMO?<p className="t-note">Conecta Supabase para configurar Bre-B.</p>:<form className="t-form" onSubmit={guardar}><label>Llave para recibir transferencias<input value={llave} onChange={e=>setLlave(e.target.value)} required minLength={2} maxLength={100} autoComplete="off" disabled={!ready||busy}/></label><label>Nombre del titular que verá el cliente<input value={titular} onChange={e=>setTitular(e.target.value)} required minLength={2} maxLength={120} autoComplete="off" disabled={!ready||busy}/></label><button className="t-primary" disabled={!ready||busy}>{busy?'Cargando…':'Guardar configuración privada'}</button></form>}
 {error&&<p className="t-alert">{error}</p>}{msg&&<p className="t-toast">{msg}</p>}
 </section>
}
const phases={anticipo:'Anticipo',saldo:'Saldo',completo:'Completo'};
const states={creado:'Cargando',cargando:'Cargando',pendiente:'Pendiente de verificar',aprobado:'Aprobado',rechazado:'Rechazado'};
export function Revision({i,onChange,mixto=false}){
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[ref,setRef]=useState(''),[verified,setVerified]=useState(false),[error,setError]=useState('');
 async function ver(){setBusy(true);setError('');try{let d;if(mixto){const {data,error}=await supabase.functions.invoke('aja-mp-prueba',{body:{accion:'ver_comprobante_mixto',comprobante_id:i.id}});if(error||!data?.url)throw Error('No se pudo abrir el comprobante privado.');d=data}else d=await invoke({accion:'ver_comprobante',comprobante_id:i.id});setUrl(d.url)}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function revisar(aprobar){
  if(aprobar&&(!verified||ref.trim().length<3))return;
  if(!window.confirm(aprobar?'¿Aprobar este ingreso SIMULADO? No registrará dinero real.':'¿Rechazar el comprobante de prueba?'))return;
  setBusy(true);setError('');
  try{const {error}=await supabase.rpc(mixto?'aja_admin_mixto_breb_prueba_revisar':'aja_admin_breb_prueba_revisar',{p_id:i.id,p_aprobar:aprobar,p_verificado:aprobar&&verified,p_referencia:aprobar?ref.trim():''});if(error)throw Error(error.message);await onChange();}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <div className="t-breb-proof"><div className="t-mp-test-row"><b>{phases[i.finalidad]}{mixto?' · Bre-B':''} · {pesos(i.monto_cop)}</b><span className={'t-mp-status '+(i.estado==='aprobado'?'ok':'')}>{states[i.estado]}</span></div>
 {!['cargando','creado'].includes(i.estado)&&<><button className="t-outline t-wide" type="button" disabled={busy} onClick={ver}>{url?'Renovar comprobante privado':'Ver comprobante privado'}</button>{url&&<img src={url} alt="Comprobante ficticio privado" className="t-breb-image" onError={()=>setUrl('')}/>}</>}
 {i.estado==='pendiente'&&<div className="t-form"><label>Referencia de ingreso ficticio<input value={ref} onChange={e=>setRef(e.target.value)} maxLength={100} placeholder="SIMULADO-123"/></label><label className="t-check"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> Confirmé el ingreso simulado; un comprobante no es prueba de abono.</label><button className="t-primary" type="button" disabled={busy||!verified||ref.trim().length<3} onClick={()=>revisar(true)}>Aprobar en pruebas</button><button className="t-outline" type="button" disabled={busy} onClick={()=>revisar(false)}>Rechazar comprobante</button></div>}
 {error&&<p className="t-alert">{error}</p>}</div>
}
export default function BrebPrueba({pedido}){
 const [url,setUrl]=useState(''),[summary,setSummary]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loaded,setLoaded]=useState(false);
 const lock=useRef(false),active=useRef(true);
 const cargar=useCallback(async()=>{
  if(DEMO||lock.current)return;
  lock.current=true;
  try{const d=await invoke({accion:'estado_admin',pedido_id:pedido.id});if(active.current){setSummary(d.resumen);setLoaded(true);setError('')}}catch(e){if(active.current)setError(e.message)}finally{lock.current=false}
 },[pedido.id]);
 useEffect(()=>{active.current=true;cargar();const t=setInterval(()=>{if(document.visibilityState==='visible')cargar()},15000);return()=>{active.current=false;clearInterval(t)}},[cargar]);
 async function generar(){
  setBusy(true);setError('');
  try{const d=await invoke({accion:'crear_enlace',pedido_id:pedido.id});if(!/^[a-f0-9]{64}$/.test(d.token||''))throw Error('Enlace inválido.');setUrl(new URL('breb.html#token='+d.token,location.href).href);await cargar()}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function copiar(){try{await navigator.clipboard.writeText(url)}catch{setError('Selecciona y copia el enlace manualmente.')}}
 return <section className="t-panel" style={{margin:'16px 0'}}><h3>Bre-B Bancolombia · pruebas</h3><p className="t-note">Sin cargo del 5 %. Solo admite comprobantes ficticios; no realiza transferencias ni afecta pagos reales.</p>
 {summary&&<><div className="t-mp-summary-totals"><div><span>Abonado en pruebas</span><b>{pesos(summary.pagado_cop)}</b></div><div><span>Saldo simulado</span><b>{pesos(summary.saldo_cop)}</b></div></div>{summary.comprobantes.map(i=><Revision key={i.id} i={i} onChange={cargar}/>)}<button type="button" className="t-outline t-wide" onClick={cargar}>Actualizar comprobantes</button></>}
 {loaded&&!summary&&<p className="t-note">Aún no hay simulaciones de Bre-B para este pedido.</p>}
 {!DEMO&&<button className="t-primary" type="button" disabled={busy||pedido.por_cotizar||!pedido.total_cop||pedido.estado==='cancelada'} onClick={generar}>{busy?'Generando…':summary?'Crear otra simulación':'Generar enlace Bre-B de prueba'}</button>}
 {url&&<div className="t-form" style={{marginTop:12}}><label>Enlace privado de prueba<input readOnly value={url} onFocus={e=>e.target.select()}/></label><button type="button" className="t-outline" onClick={copiar}>Copiar enlace</button><a href={url} target="_blank" rel="noopener noreferrer" className="t-text">Abrir simulación Bre-B ↗</a><small>Vence en 24 horas. Usa una imagen ficticia.</small></div>}
 {error&&<p className="t-alert">{error}</p>}</section>
}
