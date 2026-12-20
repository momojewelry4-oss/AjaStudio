import {useEffect,useRef,useState} from 'react';
import {solicitudPublica,solicitudWeb} from './solicitudWebApi';
import SolicitudWebCheckout,{SolicitudRecibida,ContinuarFotos} from './SolicitudWebCheckout';
let script;
function cargarWidget(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 if(script)return script;
 script=new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';el.async=true;el.defer=true;
  el.onload=()=>window.turnstile?resolve(window.turnstile):reject(Error('No se cargó la verificación'));
  el.onerror=()=>reject(Error('No se cargó la verificación'));document.head.appendChild(el);
 }).catch(e=>{script=null;throw e});
 return script;
}
export default function SolicitudPublica({onBack,resumenWhatsApp,porCotizar=false,...props}){
 const [cfg,setCfg]=useState(null),[captcha,setCaptcha]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[estado,setEstado]=useState(null);
 const node=useRef(null),widget=useRef(null),lock=useRef(false);
 useEffect(()=>{let on=true;
  (async()=>{try{
   if(/^[a-f0-9]{64}$/.test(new URLSearchParams(location.hash.slice(1)).get('token')||'')){
    try{const s=await solicitudWeb('estado');if(on){setEstado(s);return}}catch{/* enlace anterior vencido */}
   }
   const x=await solicitudPublica('publica_config');if(on)setCfg(x);
  }catch(e){if(on){setCfg({activa:false});setError(e.message)}}})();return()=>{on=false}
 },[]);
 useEffect(()=>{if(!cfg?.activa||estado||porCotizar)return;let on=true,api;
  cargarWidget().then(t=>{api=t;if(!on||!node.current)return;
   widget.current=t.render(node.current,{sitekey:cfg.sitekey,action:'aja_solicitud',theme:'auto',callback:v=>setCaptcha(v),'expired-callback':()=>setCaptcha(''),'error-callback':()=>{setCaptcha('');setError('No se pudo verificar. Recarga e inténtalo de nuevo.')}});
  }).catch(e=>{if(on)setError(e.message)});
  return()=>{on=false;if(widget.current!=null&&api){api.remove(widget.current);widget.current=null}}
 },[cfg,estado,porCotizar]);
 async function iniciar(){
  if(lock.current||!captcha)return;lock.current=true;setBusy(true);setError('');
  try{
   const r=await solicitudPublica('publica_invitar',{respuesta:captcha});
   if(!/^[a-f0-9]{64}$/.test(r.token||''))throw Error('No se pudo generar el enlace privado.');
   const next=new URL(location.href);next.searchParams.set('solicitud','privada');next.hash='token='+r.token;history.replaceState(null,'',next.href);
   setEstado({estado:'invitada'});
  }catch(e){setError(e.message);setCaptcha('');if(widget.current!=null)window.turnstile?.reset(widget.current)}
  finally{lock.current=false;setBusy(false)}
 }
 if(estado?.estado==='invitada')return <SolicitudWebCheckout {...props} porCotizar={porCotizar} onBack={onBack}/>;
 if(estado?.estado==='cargando')return <ContinuarFotos estado={estado} onDone={setEstado}/>;
 if(['recibida','registrada'].includes(estado?.estado))return <SolicitudRecibida data={estado}/>;
 const whatsapp='https://wa.me/573202651103?text='+encodeURIComponent(resumenWhatsApp||'¡Hola, Ajá Studio! Quiero confirmar mi encargo y recibir el enlace privado de pedido.');
 return <div className="aj-checkout-test"><h4>Finaliza tu pedido</h4><p className="flujo-nota">Completa tus datos, elige el anticipo del 50 % o el pago completo y continúa al pago. Solo los encargos que necesitan confirmar detalles pasarán por revisión.</p>
 {porCotizar?<p className="pedido-estado">Esta creación necesita un precio personalizado. Envíanos tu cotización por WhatsApp para confirmar el valor antes de pagar.</p>:!cfg?<p role="status">Consultando disponibilidad…</p>:cfg.activa?<><div ref={node} style={{minHeight:72}}/><button className="cotizador-agregar" type="button" disabled={!captcha||busy} onClick={iniciar}>{busy?'Verificando…':'Continuar con los datos del pedido'}</button></>:<p className="pedido-estado">Envía tu cotización por WhatsApp. Conservamos tus elecciones de figuras, destino, fecha e importe estimado en el mensaje. Te enviaremos tu enlace personal para pagar.</p>}
 {error&&<p role="alert" className="pedido-estado">{error}</p>}
 {(porCotizar||cfg?.activa===false)&&<a className="cotizador-agregar" href={whatsapp} target="_blank" rel="noopener noreferrer" style={{display:'block',textAlign:'center',marginTop:10}}>{porCotizar?'Consultar mi creación especial por WhatsApp':'Contactar al taller por WhatsApp'}</a>}
 <button className="llavero-agregar" type="button" onClick={onBack} disabled={busy}>Volver al carrito</button></div>
}
