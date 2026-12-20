import {useState} from 'react';
import {pesos} from './NuevoPedido';
export const responsables={sergio:'Sergio',alejandra:'Alejandra'};
export const responsableNombre=p=>responsables[p.responsable]||'Sin asignar';
export function ResponsableFiltro({value,onChange,pedidos=[]}){
 return <div className="t-owner-filter" aria-label="Filtrar pedidos por responsable">
  <span>Responsable <small>· no cancelados</small></span>
  <div className="t-owner-options">
   {[['todos','Todos'],['sergio','Sergio'],['alejandra','Alejandra'],['sin','Sin asignar']].map(([k,t])=>{
    const n=pedidos.filter(p=>p.estado!=='cancelada'&&(k==='todos'||(k==='sin'?!p.responsable:p.responsable===k))).length;
    return <button type="button" key={k} aria-pressed={value===k} className={value===k?'t-owner-active':''} onClick={()=>onChange(k)}>{t}<span>{n}</span></button>
   })}
  </div>
 </div>
}
export function GestionPedido({pedido,saldo,pagos,onAsignar,onDescuento,onCancelar,loading}){
 const [resp,setResp]=useState(pedido.responsable||'');
 const [modo,setModo]=useState('cop'),[valor,setValor]=useState(String(pedido.descuento_cop||0));
 const [motivo,setMotivo]=useState(''),[cancelMotivo,setCancelMotivo]=useState('');
 const [open,setOpen]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const subtotal=Number(pedido.subtotal_cop||0),envio=Number(pedido.costo_envio_cop||0);
 const importe=valor.trim()!==''?Number(valor):NaN;
 const descuento=modo==='porcentaje'?Math.round(subtotal*importe/100):importe;
 const valido=Number.isFinite(importe)&&importe>=0&&(modo==='porcentaje'?importe<=100&&Math.abs(importe*100-Math.round(importe*100))<1e-6:Number.isInteger(importe)&&importe<=subtotal);
 const total=subtotal-descuento+envio;
 const pagado=Number(saldo.pagado_cop||0);
 const sinEditar=['cancelada','enviada','entregada'].includes(pedido.estado);
 const cobroPendiente=pagos.some(p=>['creado','pendiente','en_disputa'].includes(p.estado));
 const dineroRecibido=pagos.some(p=>Number(p.monto_confirmado_cop||0)>Number(p.monto_reembolsado_cop||0))||pagado>0;
 const cambiarTotal=!sinEditar&&!pedido.por_cotizar&&pedido.total_cop!=null&&!cobroPendiente;
 const puedeCancelar=!sinEditar&&!cobroPendiente&&!dineroRecibido;
 async function run(fn){if(busy||loading)return;setBusy(true);setErr('');try{await fn();setOpen('')}catch(e){setErr(e.message||'No se pudo guardar.')}finally{setBusy(false)}}
 return <section className="t-gestion">
 <h3>Gestión del pedido</h3>
 <div className="t-owner-current"><label>Asignar responsable<select value={resp} disabled={pedido.estado==='cancelada'||busy||loading} onChange={e=>setResp(e.target.value)}><option value="">Sin asignar</option><option value="sergio">Sergio</option><option value="alejandra">Alejandra</option></select></label><button className="t-outline" type="button" disabled={busy||loading||pedido.estado==='cancelada'||resp===(pedido.responsable||'')} onClick={()=>run(()=>onAsignar(resp||null))}>Guardar responsable</button></div>
 {pedido.estado==='cancelada'?<p className="t-archive-note">Pedido cancelado. {pedido.motivo_cancelacion||'El registro se conserva en el historial.'}</p>:<>
 <div className="t-gestion-price"><div><span>Subtotal</span><b>{pesos(subtotal)}</b></div><div><span>Descuento actual</span><b>− {pesos(pedido.descuento_cop)}</b></div><div><span>Envío acordado</span><b>{pesos(envio)}</b></div></div>
 <div className="t-gestion-actions"><button type="button" className="t-outline" disabled={!cambiarTotal||busy||loading} onClick={()=>{setOpen(open==='descuento'?'':'descuento');setErr('')}}>{open==='descuento'?'Cerrar descuento':'Editar descuento'}</button><button type="button" className="t-danger-text" disabled={!puedeCancelar||busy||loading} onClick={()=>{setOpen(open==='cancelar'?'':'cancelar');setErr('')}}>{open==='cancelar'?'Volver':'Cancelar pedido'}</button></div>
 {cobroPendiente&&<p className="t-note">Primero concilia el cobro pendiente o en disputa antes de editar o cancelar.</p>}
 {dineroRecibido&&!sinEditar&&<p className="t-note">Este pedido tiene dinero recibido. No se puede cancelar hasta conciliar la devolución.</p>}
 {open==='descuento'&&<form className="t-edit-discount" onSubmit={e=>{e.preventDefault();if(!valido||total<pagado||motivo.trim().length<3)return;run(()=>onDescuento({tipo:modo,valor:importe,motivo:motivo.trim(),descuento,total}))}}>
 <div className="t-manual-grid"><label>Tipo de descuento<select value={modo} onChange={e=>{setModo(e.target.value);setValor(e.target.value==='porcentaje'?'0':String(pedido.descuento_cop||0))}}><option value="cop">Valor en pesos</option><option value="porcentaje">Porcentaje</option></select></label>
 <label>{modo==='porcentaje'?'Descuento (%)':'Descuento (COP)'}<input type="number" required min="0" step={modo==='porcentaje'?'0.01':'1'} max={modo==='porcentaje'?100:subtotal} value={valor} onChange={e=>setValor(e.target.value)}/></label></div>
 <p className="t-note">Reemplaza el descuento anterior y se aplica a las creaciones y accesorios, sin cambiar el envío acordado.</p>
 <div className="t-discount-preview"><div><span>Nuevo descuento</span><b>{valido?pesos(descuento):'—'}</b></div><div><span>Nuevo total</span><b>{valido?pesos(total):'—'}</b></div><div><span>Confirmado</span><b>{pesos(pagado)}</b></div><div><span>Nuevo saldo</span><b>{valido&&total>=pagado?pesos(total-pagado):'—'}</b></div></div>
 {valido&&total<pagado&&<p className="t-alert">El nuevo total no puede ser inferior al dinero ya recibido.</p>}
 <label>Motivo del descuento<input required minLength={3} maxLength={300} placeholder="Promoción, ajuste acordado…" value={motivo} onChange={e=>setMotivo(e.target.value)}/></label>
 <button type="submit" className="t-primary" disabled={!valido||total<pagado||motivo.trim().length<3||busy||loading}>{busy?'Guardando…':'Guardar descuento'}</button>
 </form>}
 {open==='cancelar'&&<form className="t-edit-discount t-cancel-box" onSubmit={e=>{e.preventDefault();if(cancelMotivo.trim().length<3||!puedeCancelar)return;run(()=>onCancelar(cancelMotivo.trim()))}}><p>El pedido saldrá de producción y no tendrá saldo pendiente. Sus datos, fotografías e historial se conservarán. No se devuelve dinero automáticamente.</p><label>Motivo de cancelación<textarea required rows={2} minLength={3} maxLength={300} value={cancelMotivo} onChange={e=>setCancelMotivo(e.target.value)} placeholder="Pedido duplicado, prueba, solicitud del cliente…"/></label><button type="submit" className="t-danger" disabled={busy||loading||cancelMotivo.trim().length<3}>{busy?'Cancelando…':'Confirmar cancelación'}</button></form>}
 </>}
 {err&&<p className="t-alert" role="alert">{err}</p>}
 </section>
}
