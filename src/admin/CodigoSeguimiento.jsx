import {useState} from 'react';
import {supabase,DEMO} from './cliente';
import {seguimiento} from '../cliente/api';
export default function CodigoSeguimiento({pedido}){
 const [code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const telefono=String(pedido.cliente_snapshot?.celular||'').replace(/\D/g,'');const numero=telefono.length===10?'57'+telefono:telefono;
 const link=numero.length>=11&&numero.length<=15&&code?'https://wa.me/'+numero+'?text='+encodeURIComponent('¡Hola! 🤍 Tu pedido '+pedido.referencia+' está registrado en Ajá Studio. Consulta el progreso, las fotos y tus pagos en https://ajastudio.online/mi-pedido.html con este código privado: '+code+'. No lo compartas públicamente.'):null;
 async function run(accion){
  if(busy)return;setBusy(true);setError('');setMsg('');
  try{const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error('Inicia sesión nuevamente.');const d=await seguimiento(accion,{pedido_id:pedido.id},session.access_token);if(d.codigo)setCode(d.codigo);else{setCode('');setMsg('Códigos anteriores revocados. Puedes generar uno nuevo. Los enlaces privados ya compartidos conservan su vigencia.')}}
  catch(e){setError(e.message)}finally{setBusy(false)}
 }
 if(DEMO||pedido.estado==='cancelada')return null;
 return <section className="t-panel" style={{margin:'16px 0'}}><h3>Seguimiento del cliente</h3><p className="t-note">Genera un código seguro para que el cliente consulte su pedido desde cualquier dispositivo. Los códigos duran un año; se permiten hasta cinco activos por pedido.</p>
 <button type="button" className="t-primary" disabled={busy} onClick={()=>run('codigo_admin')}>{busy?'Preparando…':'Generar código privado'}</button>
 {code&&<div className="t-form" style={{marginTop:10}}><label>Código<input readOnly value={code} onFocus={e=>e.target.select()}/></label><button className="t-outline" type="button" onClick={()=>navigator.clipboard.writeText(code).then(()=>setMsg('Código copiado.')).catch(()=>setError('Copia el código manualmente.'))}>Copiar código</button>{link?<a href={link} className="t-primary" target="_blank" rel="noopener noreferrer" style={{textAlign:'center'}}>Enviar seguimiento por WhatsApp ↗</a>:<p className="t-note">No hay un celular válido; copia el código y envíalo al cliente.</p>}</div>}
 <button type="button" className="t-outline t-wide" disabled={busy} onClick={()=>{if(window.confirm('¿Invalidar todos los códigos anteriores? Los enlaces privados ya abiertos seguirán funcionando hasta su vencimiento.'))run('revocar_codigos')}}>Revocar códigos de seguimiento</button>
 {msg&&<p role="status" className="t-toast">{msg}</p>}{error&&<p role="alert" className="t-alert">{error}</p>}
 </section>
}
