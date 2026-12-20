import {useState} from 'react';
import {supabase,DEMO} from './cliente';
import {seguimiento} from '../cliente/api';
async function limpiar(){
 const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error('Inicia sesión nuevamente.');
 return seguimiento('limpiar_media',{},session.access_token);
}
export function LimpiezaPendiente(){
 const [busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 if(DEMO)return null;
 return <section className="t-panel"><h3>Almacenamiento de pruebas</h3><p className="t-note">Elimina de Cloudinary las fotos pendientes de pedidos de prueba ya eliminados.</p><button type="button" className="t-outline" disabled={busy} onClick={async()=>{setBusy(true);try{const d=await limpiar();setMsg(d.eliminadas+' fotos eliminadas · '+d.pendientes+' pendientes.')}catch(e){setMsg(e.message)}finally{setBusy(false)}}}>{busy?'Limpiando…':'Limpiar fotografías pendientes'}</button>{msg&&<p role="status">{msg}</p>}</section>
}
export default function LimpiezaPedido({pedido,pagos,onChange,onClose}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[msg,setMsg]=useState(''),[ref,setRef]=useState(''),[show,setShow]=useState(false);
 const puedeArchivar=['entregada','cancelada'].includes(pedido.estado);
 const puedeEliminar=['por_confirmar','cancelada'].includes(pedido.estado)&&pagos.length===0;
 async function archivar(){setBusy(true);setError('');try{const {error}=await supabase.rpc('aja_admin_archivar',{p_pedido:pedido.id,p_archivar:!pedido.archivado_en});if(error)throw Error(error.message);await onChange();onClose()}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function borrar(e){e.preventDefault();if(ref!==pedido.referencia||busy)return;setBusy(true);setError('');try{
  const {data:n,error}=await supabase.rpc('aja_admin_purgar_prueba',{p_pedido:pedido.id,p_referencia:ref});if(error)throw Error(error.message);
  let aviso='Pedido de prueba eliminado.';
  if(n>0){try{const d=await limpiar();aviso+=' Fotos pendientes de limpiar: '+d.pendientes+'.'}catch{aviso+=' Las fotos quedaron en la cola de limpieza en Reportes.'}}
  await onChange();onClose(aviso);
 }catch(e){setError(e.message)}finally{setBusy(false)}}
 if(DEMO)return null;
 return <section className="t-panel"><h3>Archivo y limpieza</h3>
 {puedeArchivar&&<button type="button" className="t-outline" disabled={busy} onClick={archivar}>{pedido.archivado_en?'Restaurar pedido':'Archivar pedido'}</button>}
 <p className="t-note">El archivo separa los pedidos cerrados sin borrar pagos ni el historial. Los pedidos entregados archivados siguen disponibles para el cliente.</p>
 {puedeEliminar?<><button type="button" className="t-danger-text" disabled={busy} onClick={()=>{setRef('');setShow(v=>!v)}}>Eliminar pedido de prueba definitivamente</button>
 {show&&<form className="t-form" onSubmit={borrar}><p>Solo para un pedido ficticio sin cobros reales. Se eliminan sus datos del pedido y fotos; los registros anteriores de Sheets y el cliente se conservan. Esta acción no se puede deshacer.</p><label>Escribe la referencia exacta: {pedido.referencia}<input value={ref} required onChange={e=>setRef(e.target.value)} /></label><button type="submit" className="t-danger-text" disabled={busy||ref!==pedido.referencia}>Confirmar eliminación</button></form>}</>:<p className="t-note">No se elimina un pedido con cobros registrados o producción activa. Puedes archivarlo cuando esté cerrado.</p>}
 {error&&<p role="alert" className="t-alert">{error}</p>}{msg&&<p role="status">{msg}</p>}</section>
}
