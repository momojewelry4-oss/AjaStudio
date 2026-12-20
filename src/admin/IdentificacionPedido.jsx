import {useState} from 'react';
import {DEMO,supabase} from './cliente';
import DocumentoEnvio,{documentoVacio,documentoValido,normalizarDocumento} from '../DocumentoEnvio';
export default function IdentificacionPedido({pedido}){
 const [visible,setVisible]=useState(false),[doc,setDoc]=useState({...documentoVacio}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');
 async function abrir(){
  if(visible){setVisible(false);setDoc({...documentoVacio});setSaved('');setError('');return}
  setBusy(true);setError('');
  try{if(!DEMO){const {data,error}=await supabase.rpc('aja_admin_leer_documento_envio',{p_pedido:pedido.id});if(error)throw error;setDoc(data||{...documentoVacio})}else setDoc(pedido.documento_envio||{...documentoVacio});setVisible(true)}
  catch{setError('No se pudo consultar el documento. Verifica la actualización SQL.')}finally{setBusy(false)}
 }
 async function guardar(e,borrar=false){
  e?.preventDefault();if(busy)return;
  setError('');setSaved('');
  if(!borrar&&!documentoValido(doc)){setError('Completa el documento y el nombre de quien recibe.');return}
  if(borrar&&!window.confirm('¿Quitar el documento de identificación de este pedido?'))return;
  setBusy(true);
  try{if(!DEMO){const {error}=await supabase.rpc('aja_admin_guardar_documento_envio',{p_pedido:pedido.id,p_documento:borrar?null:normalizarDocumento(doc)});if(error)throw error}
   if(borrar)setDoc({...documentoVacio});setSaved(borrar?'Documento eliminado.':'Documento guardado.')
  }catch{setError('No se pudo guardar el documento.')}finally{setBusy(false)}
 }
 return <section className="t-panel" style={{margin:'12px 0'}}><button className="t-outline" disabled={busy} type="button" onClick={abrir}>{visible?'Ocultar identificación':'Ver / editar documento de envío'}</button>
 {visible&&<form onSubmit={guardar} className="t-manual-grid"><DocumentoEnvio value={doc} onChange={setDoc} nombreSugerido={pedido.cliente_snapshot?.nombre} disabled={busy}/><p className="t-note t-full">Uso exclusivo del taller para coordinar el envío. No se sincroniza con Sheets.</p><button type="submit" className="t-primary" disabled={busy}>Guardar documento</button><button type="button" className="t-outline" disabled={busy||!doc.numero} onClick={()=>guardar(null,true)}>Quitar documento</button></form>}
 {error&&<p className="t-alert" role="alert">{error}</p>}{saved&&<p role="status" className="t-note">{saved}</p>}</section>
}
