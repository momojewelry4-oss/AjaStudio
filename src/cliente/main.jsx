import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {seguimiento} from './api';
import '../pedido/pedido.css';
import './cliente.css';
const contacto='https://wa.me/573202651103?text='+encodeURIComponent('¡Hola, Ajá Studio! Necesito recuperar el código privado de mi pedido.');
function App(){
 const [code,setCode]=useState(''),[captcha,setCaptcha]=useState(''),[cfg,setCfg]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const target=useRef(null),widget=useRef(null),lock=useRef(false);
 useEffect(()=>{let live=true;seguimiento('config_codigo').then(d=>{if(live)setCfg(d)}).catch(()=>{if(live)setError('No se pudo conectar. Intenta más tarde.')});return()=>{live=false}},[]);
 useEffect(()=>{if(!cfg?.sitekey)return;let live=true;
  const render=()=>{if(!live||!target.current)return;widget.current=window.turnstile.render(target.current,{sitekey:cfg.sitekey,action:'aja_seguimiento',theme:'auto',callback:setCaptcha,'expired-callback':()=>setCaptcha(''),'error-callback':()=>{setCaptcha('');setError('No se pudo verificar. Recarga la página.')}})};
  if(window.turnstile)render();else{const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;script.onload=render;script.onerror=()=>setError('No se pudo cargar la verificación.');document.head.appendChild(script)}
  return()=>{live=false;if(widget.current!=null)window.turnstile?.remove(widget.current)};
 },[cfg]);
 async function abrir(e){e.preventDefault();if(lock.current||!captcha)return;lock.current=true;setBusy(true);setError('');
  try{const d=await seguimiento('abrir_codigo',{codigo:code,respuesta:captcha});if(!/^[a-f0-9]{64}$/.test(d.token||''))throw Error('No se pudo abrir el pedido.');try{sessionStorage.setItem('aja-codigo-'+d.token,code.replace(/-/g,'').match(/.{5}/g).join('-'))}catch{}location.assign('/pago.html#token='+d.token)}
  catch(e){setError(e.message);setCaptcha('');if(widget.current!=null)window.turnstile?.reset(widget.current)}
  finally{setBusy(false);lock.current=false}
 }
 return <main className="pay cliente-cuenta"><a href="/" aria-label="Volver a Ajá Studio" style={{textDecoration:'none'}}><div className="pay-brand">ajá<span>STUDIO</span></div></a><section className="pay-card"><h1>Mi pedido</h1><p className="pay-intro">Consulta el progreso de tu figura, las fotos del taller y el saldo pendiente.</p>
 <form onSubmit={abrir}><label>Código privado de pedido<input type="text" autoCapitalize="characters" autoComplete="off" maxLength={23} spellCheck={false} value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g,''))} placeholder="XXXXX-XXXXX-XXXXX-XXXXX" required/></label>
 <p className="pay-small">Es el código de 20 caracteres que recibiste al registrar tu pedido. No necesitas cuenta ni contraseña.</p>
 {cfg?.sitekey?<div ref={target}/>:<p className="pay-small">{cfg?'La verificación no está disponible. Escríbenos para consultar tu pedido.':'Cargando verificación…'}</p>}
 <button className="pay-button" disabled={busy||!captcha||code.replace(/-/g,'').length!==20}>{busy?'Consultando…':'Consultar mi pedido'}</button></form>
 {error&&<p role="alert" className="pay-warning">{error}</p>}<a className="cliente-retorno" href={contacto} target="_blank" rel="noopener noreferrer">¿Perdiste tu código? Escríbenos a WhatsApp</a>
 </section><p className="pay-foot"><a href="/">Volver a la tienda</a></p></main>
}
createRoot(document.getElementById('root')).render(<App/>);
