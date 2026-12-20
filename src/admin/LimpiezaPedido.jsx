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
 return <section className="t-panel"><h3>Almacenamiento de fotografías</h3><p className="t-note">Libera en Cloudinary las fotografías que quedaron pendientes después de eliminar pruebas o limpiar pedidos.</p><button type="button" className="t-outline" disabled={busy} onClick={async()=>{setBusy(true);try{const d=await limpiar();setMsg(d.eliminadas+' fotos eliminadas · '+d.pendientes+' pendientes.')}catch(e){setMsg(e.message)}finally{setBusy(false)}}}>{busy?'Limpiando…':'Limpiar fotografías pendientes'}</button>{msg&&<p role="status">{msg}</p>}</section>
}

export default function LimpiezaPedido({pedido,pagos,onChange,onClose}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[accion,setAccion]=useState(''),[confirmado,setConfirmado]=useState(false),[fotos,setFotos]=useState(false),[prueba,setPrueba]=useState(false);
 const cerrado=['entregada','cancelada'].includes(pedido.estado);
 const fotosPermitidas=cerrado&&!pagos.some(p=>['creado','pendiente','en_disputa'].includes(p.estado));
 function elegir(a){if(busy)return;setAccion(v=>v===a?'':a);setConfirmado(false);setFotos(false);setPrueba(false);setError('')}
 async function ejecutar(e){
  e.preventDefault();if(busy||!confirmado||!accion)return;setBusy(true);setError('');
  try{
   let resultado, aviso;
   if(accion==='borrar'){
    resultado=await supabase.rpc('aja_admin_eliminar_taller',{p_pedido:pedido.id,p_referencia:pedido.referencia,p_confirmacion:'ELIMINAR DEL TALLER',p_prueba:prueba});
    aviso=resultado.data?.modo==='eliminado'?'Prueba eliminada definitivamente. Sheets se actualizará.':'Pedido eliminado de todas las listas del taller. Se conservó el registro financiero necesario.';
   }else if(accion==='restaurar'){
    resultado=await supabase.rpc('aja_admin_archivar',{p_pedido:pedido.id,p_archivar:false});
    aviso='Pedido restaurado al taller.';
   }else{
    resultado=await supabase.rpc('aja_admin_retirar_pedido',{p_pedido:pedido.id,p_referencia:pedido.referencia,p_borrar_fotos:fotosPermitidas&&fotos});
    aviso='Pedido retirado del taller. Registro financiero conservado.';
   }
   if(resultado.error)throw Error(resultado.error.message);
   if(Number(resultado.data?.fotos_pendientes??resultado.data)>0){
    try{const d=await limpiar();if(d.pendientes)aviso+=' Fotos pendientes: '+d.pendientes+' (Reportes).'}
    catch{aviso+=' Las fotos quedaron en la cola de limpieza de Reportes.'}
   }
   await onChange();onClose(aviso);
  }catch(e){setError(e.message||'No se pudo completar la operación.')}finally{setBusy(false)}
 }
 if(DEMO)return null;
 if(pedido.eliminado_taller_en)return <section className="t-panel"><h3>Eliminado del taller</h3><p className="t-note">Solo registro financiero. No aparece en Pedidos, Producción ni Archivados.</p></section>;
 return <section className="t-panel t-limpieza" aria-label="Retirar o eliminar pedido">
  <h3>Limpiar pedido</h3>
  {pedido.archivado_en&&<p className="t-note"><strong>Archivado.</strong> Conserva su estado y sus pagos. Puedes restaurarlo cuando quieras.</p>}
  <div className="t-limpieza-acciones">
   <button type="button" className="t-outline" disabled={busy} onClick={()=>elegir('retirar')}>{pedido.archivado_en?'Limpiar archivo':'Retirar del taller · conservar pagos'}</button>
   {pedido.archivado_en&&<button type="button" className="t-outline" disabled={busy} onClick={()=>elegir('restaurar')}>Restaurar pedido</button>}
   <button type="button" className="t-danger-text" disabled={busy} onClick={()=>elegir('borrar')}>Eliminar definitivamente del taller</button>
  </div>
  {accion&&<form className="t-form t-limpieza-confirmar" onSubmit={ejecutar}>
   {accion==='borrar'?<>
    <p><strong>{pedido.referencia}</strong> desaparecerá de Pedidos, Producción y Archivados, incluso si figura pagado. No podrás restaurarlo desde el taller. Los movimientos de pasarela y la contabilidad real se conservan.</p>
    <label className="t-limpieza-check"><input type="checkbox" checked={prueba} onChange={e=>setPrueba(e.target.checked)}/><span>Es una prueba. No recibí dinero real por los abonos registrados manualmente.</span></label>
    {prueba&&<p className="t-note">Se eliminan los abonos manuales ficticios y se revocan sus enlaces. Si no hay operaciones externas, se borra la prueba completa. Un cobro externo ya iniciado podría seguir vigente y debe conciliarse.</p>}
    <label className="t-limpieza-check"><input type="checkbox" checked={confirmado} onChange={e=>setConfirmado(e.target.checked)}/><span>Confirmo que quiero eliminar este pedido del taller.</span></label>
   </>:accion==='restaurar'?<>
    <p>Volverá a las vistas del taller en su estado actual. Las fotografías ya eliminadas no se recuperan.</p>
    <label className="t-limpieza-check"><input type="checkbox" checked={confirmado} onChange={e=>setConfirmado(e.target.checked)}/><span>Confirmo que quiero restaurar {pedido.referencia}.</span></label>
   </>:<>
    <p>El pedido desaparecerá de las vistas operativas. Se conservarán sus pagos, saldo, productos, estado, comprobantes, registro de Sheets y acceso del cliente. Podrás consultarlo desde Pedidos → Archivados y desde Pagos.</p>
    {!cerrado&&<p className="t-alert">Este pedido aún no está cerrado. Retirarlo no cancela el pedido, no detiene los cobros y no cambia su estado de fabricación.</p>}
    {fotosPermitidas?<label className="t-limpieza-check"><input type="checkbox" checked={fotos} onChange={e=>setFotos(e.target.checked)}/><span>También eliminar definitivamente las fotos de referencia, avance y figura terminada. Se conservan los comprobantes de pago.</span></label>:<p className="t-note">Las fotos se conservan hasta que el pedido se cierre y no existan cobros pendientes.</p>}
    <label className="t-limpieza-check"><input type="checkbox" checked={confirmado} onChange={e=>setConfirmado(e.target.checked)}/><span>Confirmo que quiero retirar {pedido.referencia}{fotos?' y eliminar sus fotos operativas':''}.</span></label>
   </>}
   <button type="submit" className={accion==='borrar'?'t-danger':'t-primary'} disabled={busy||!confirmado}>{busy?'Procesando…':accion==='borrar'?'Eliminar definitivamente':accion==='restaurar'?'Confirmar restauración':'Confirmar limpieza'}</button>
   <button type="button" className="t-outline" disabled={busy} onClick={()=>elegir(accion)}>Volver</button>
  </form>}
  {error&&<p role="alert" className="t-alert">{error}</p>}
 </section>
}
