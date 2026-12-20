import {useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {seguimiento} from './api';
import '../pedido/pedido.css';
import './cliente.css';
const contacto='https://wa.me/573202651103?text='+encodeURIComponent('¡Hola, Ajá Studio! Necesito recuperar el código privado de mi pedido.');
const normalizar=v=>v.toUpperCase().replace(/[\s-]/g,'');
const valido=v=>/^[0-9A-HJKMNP-TV-Z]{20}$/.test(normalizar(v));
function App(){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 async function abrir(e){
  e.preventDefault();
  if(lock.current)return;
  if(!valido(code)){setError('Escribe el código privado completo de 20 caracteres.');return}
  lock.current=true;setBusy(true);setError('');
  try{
   const limpio=normalizar(code),formateado=limpio.match(/.{5}/g).join('-');
   const d=await seguimiento('abrir_codigo',{codigo:formateado});
   if(!/^[a-f0-9]{64}$/.test(d.token||''))throw Error('No se pudo abrir el pedido. Vuelve a intentar.');
   try{sessionStorage.setItem('aja-codigo-'+d.token,formateado)}catch{}
   location.assign('/pago.html#token='+d.token);
  }catch(e){setError(e.message==='Failed to fetch'?'No se pudo conectar. Revisa tu conexión y vuelve a intentar.':e.message||'No se pudo consultar el pedido. Vuelve a intentar.')}
  finally{setBusy(false);lock.current=false}
 }
 return <main className="pay cliente-cuenta"><a href="/" aria-label="Volver a Ajá Studio" style={{textDecoration:'none'}}><div className="pay-brand">ajá<span>STUDIO</span></div></a><section className="pay-card"><h1>Mi pedido</h1><p className="pay-intro">Consulta el progreso de tu figura, las fotos del taller y el saldo pendiente.</p>
 <form onSubmit={abrir}><label>Código privado de pedido<input type="text" autoCapitalize="characters" autoComplete="off" maxLength={40} spellCheck={false} disabled={busy} value={code} onChange={e=>{setCode(e.target.value.toUpperCase());setError('')}} placeholder="XXXXX-XXXXX-XXXXX-XXXXX" required/></label>
 <p className="pay-small">Es el código de 20 caracteres que recibiste al registrar tu pedido. No necesitas cuenta ni contraseña.</p>
 <button type="submit" className="pay-button" disabled={busy}>{busy?'Consultando…':'Consultar mi pedido'}</button>
 {busy&&<p role="status" className="pay-small">Estamos buscando tu pedido…</p>}
 </form>
 {error&&<p role="alert" className="pay-warning">{error}</p>}<a className="cliente-retorno" href={contacto} target="_blank" rel="noopener noreferrer">¿Perdiste tu código? Escríbenos a WhatsApp</a>
 </section><p className="pay-foot"><a href="/">Volver a la tienda</a></p></main>
}
createRoot(document.getElementById('root')).render(<App/>);
