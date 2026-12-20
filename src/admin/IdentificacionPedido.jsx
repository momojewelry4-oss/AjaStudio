import {useState} from 'react';
import {DEMO,supabase} from './cliente';
import {camposEntrega} from '../DatosEnvio';
import DocumentoEnvio,{documentoVacio,documentoValido,normalizarDocumento,TIPOS_DOCUMENTO} from '../DocumentoEnvio';

export default function IdentificacionPedido({pedido,cliente}){
 const [visible,setVisible]=useState(false),[doc,setDoc]=useState({...documentoVacio}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');
 const datos=camposEntrega(pedido,cliente);
 const campos=[
  ['Celular de contacto / WhatsApp',datos.celular],
  ['Celular de quien recibe (si es diferente)',datos.celularDestinatario],
  ['Departamento',datos.departamento],
  ['Ciudad o municipio',datos.municipio],
  ['Dirección',datos.direccion],
  ['Barrio o vereda',datos.barrio],
  ['Apartamento, torre o interior',datos.complemento],
  ['Indicaciones para la entrega',datos.indicaciones]
 ];
 async function abrir(){
  if(visible){setVisible(false);setDoc({...documentoVacio});setSaved('');setError('');return}
  setBusy(true);setError('');
  try{
   if(!DEMO){const {data,error}=await supabase.rpc('aja_admin_leer_documento_envio',{p_pedido:pedido.id});if(error)throw error;setDoc(data||{...documentoVacio})}
   else setDoc(pedido.documento_envio||{...documentoVacio});
   setVisible(true);
  }catch{setError('No se pudo consultar el documento. Verifica la actualización SQL de documentos.')}finally{setBusy(false)}
 }
 async function guardar(e,borrar=false){
  e?.preventDefault();if(busy)return;
  setError('');setSaved('');
  if(!borrar&&!documentoValido(doc)){setError('Completa el documento y el nombre de quien recibe.');return}
  if(borrar&&!window.confirm('¿Quitar el documento de identificación de este pedido?'))return;
  setBusy(true);
  try{
   if(!DEMO){const {error}=await supabase.rpc('aja_admin_guardar_documento_envio',{p_pedido:pedido.id,p_documento:borrar?null:normalizarDocumento(doc)});if(error)throw error}
   if(borrar)setDoc({...documentoVacio});setSaved(borrar?'Documento eliminado.':'Documento guardado.');
  }catch{setError('No se pudo guardar el documento.')}finally{setBusy(false)}
 }
 async function copiar(){
  if(!visible||!documentoValido(doc))return;
  const tipo=TIPOS_DOCUMENTO.find(([k])=>k===doc.tipo)?.[1]||doc.tipo;
  const lineas=[
   ['Destinatario',doc.nombre],
   ['Documento',tipo+' '+doc.numero],
   ...campos,
  ].filter(([,v])=>v).map(([k,v])=>k+': '+v);
  try{await navigator.clipboard.writeText(lineas.join('\n'));setSaved('Datos copiados. Compártelos únicamente con la transportadora que prepara el envío.');setError('')}
  catch{setError('No se pudo copiar. Selecciona los datos manualmente.')}
 }
 return <section className="t-panel t-envio-datos">
  <h3>Datos de envío</h3>
  <p className="t-note">Información registrada para preparar el despacho.</p>
  <div className="t-envio-grid">
   {campos.map(([label,value])=><div key={label}><span>{label}</span><strong className={value?'':'t-envio-falta'}>{value||'No registrado'}</strong></div>)}
  </div>
  <div className="t-envio-privado">
   <button className="t-outline" disabled={busy} type="button" onClick={abrir}>{busy?'Consultando…':visible?'Ocultar identificación':'Ver / editar documento de envío'}</button>
   {!visible&&<p className="t-note">El nombre y documento del destinatario están protegidos. Abre la identificación para consultarlos.</p>}
   {visible&&<form onSubmit={guardar} className="t-manual-grid">
    <DocumentoEnvio value={doc} onChange={setDoc} nombreSugerido={datos.cliente||undefined} disabled={busy}/>
    {!doc.numero&&<p className="t-note t-full">Este pedido no tiene documento registrado todavía. Puedes completarlo aquí.</p>}
    <p className="t-note t-full">El documento no se sincroniza con Sheets.</p>
    <button type="submit" className="t-primary" disabled={busy}>Guardar documento</button>
    <button type="button" className="t-outline" disabled={busy||!doc.numero} onClick={()=>guardar(null,true)}>Quitar documento</button>
    <button type="button" className="t-outline t-full" disabled={busy||!documentoValido(doc)} onClick={copiar}>Copiar datos completos para el envío</button>
   </form>}
  </div>
  {error&&<p className="t-alert" role="alert">{error}</p>}{saved&&<p role="status" className="t-note">{saved}</p>}
 </section>
}
