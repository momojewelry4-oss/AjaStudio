import {useEffect,useState,useRef} from 'react';
import {seguimiento} from './api';
export default function CodigoPedido({token}){
 const [codigo,setCodigo]=useState(()=>{try{return sessionStorage.getItem('aja-codigo-'+token)||''}catch{return ''}}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[existe,setExiste]=useState(false);
 const lock=useRef(false);
 async function generar(primero){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const d=await seguimiento('emitir_codigo',{token,solo_primero:primero});
   if(d.codigo){setCodigo(d.codigo);try{sessionStorage.setItem('aja-codigo-'+token,d.codigo)}catch{}}
   else setExiste(true);
  }catch(e){setError(e.message)}finally{setBusy(false);lock.current=false}
 }
 useEffect(()=>{if(!codigo)generar(true)},[]);
 return <section className="cliente-etapa"><strong>Tu código privado</strong>
 {codigo?<><p>Guárdalo para consultar tu pedido desde otro dispositivo.</p><code style={{display:'block',fontSize:18,letterSpacing:1,margin:'12px 0',overflowWrap:'anywhere'}}>{codigo}</code><button className="pay-secondary" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(codigo)}catch{setError('Selecciona y copia el código manualmente.')}}}>Copiar código</button></>:<><p>{busy?'Preparando tu código…':existe?'Ya tienes un código activo. Si no lo conservaste, puedes generar otro.':'Puedes obtener un código para volver a consultar el pedido.'}</p><button type="button" className="pay-secondary" disabled={busy} onClick={()=>generar(false)}>Obtener código privado</button></>}
 {error&&<p role="status" className="pay-small">{error}</p>}
 </section>
}
