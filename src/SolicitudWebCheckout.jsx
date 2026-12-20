import {useEffect,useRef,useState} from 'react';
import {solicitudWeb} from './solicitudWebApi.js';
import {comprimirWebp} from './comprimirWebp.js';
import InformacionComercial from './InformacionComercial';
import {dinero} from './promo.js';
export function SolicitudRecibida({data}){
 return <div className="pedido-estado" role="status"><h4>¡Solicitud recibida!</h4><p>Tu referencia: <strong>{data.referencia}</strong></p><p>Revisaremos tu encargo, la fecha y el destino antes de confirmar el pedido. Todavía no se realizó ningún cobro.</p><a href={new URL('pago.html'+location.hash,location.href).href}>Guardar enlace privado de estado y pago</a><p>Podrás consultar tu pedido aquí cuando el taller lo confirme.</p></div>;
}
export function ContinuarFotos({estado,onDone}){
 const [pendientes,setPendientes]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progreso,setProgreso]=useState('');
 const lock=useRef(false);
 async function enviar(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const actual=await solicitudWeb('estado');
   if(['recibida','registrada'].includes(actual.estado)){onDone(actual);return}
   for(const f of actual.fotos.filter(x=>x.estado!=='lista')){
    const file=pendientes[f.posicion+'-'+f.numero];if(!file)throw Error('Selecciona la foto '+f.numero+' de la figura '+f.posicion+'.');
    setProgreso('Guardando foto '+f.numero+' de figura '+f.posicion+'…');
    await solicitudWeb('subir',{pos:f.posicion,num:f.numero},await comprimirWebp(file));
   }
   onDone(await solicitudWeb('finalizar'));
  }catch(e){setError(e.message)}finally{lock.current=false;setBusy(false)}
 }
 return <div className="pedido-estado"><h4>Completa las fotografías faltantes</h4><p>Tu referencia: {estado.referencia}. Tus datos ya quedaron guardados de forma privada; no dupliques el pedido.</p>
 {estado.fotos.filter(x=>x.estado!=='lista').map(f=><label className="campo-completo" key={f.posicion+'-'+f.numero}>Figura {f.posicion} · referencia {f.numero}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>setPendientes(v=>({...v,[f.posicion+'-'+f.numero]:e.target.files[0]}))}/></label>)}
 {error&&<p role="alert">{error}</p>}{progreso&&<p role="status">{progreso}</p>}<button className="cotizador-agregar" type="button" disabled={busy} onClick={enviar}>{busy?'Subiendo…':'Completar solicitud'}</button></div>
}
export default function SolicitudWebCheckout({carrito,envio,descuento,fecha,onBack,onCompleted}){
 const [quote,setQuote]=useState(null),[plan,setPlan]=useState('anticipo'),[busy,setBusy]=useState(true),[error,setError]=useState(''),[progreso,setProgreso]=useState(''),[started,setStarted]=useState(false),[done,setDone]=useState(null);
 const [contact,setContact]=useState({nombre:'',celular:'',email:'',direccion:'',barrio:'',consentimiento:false});
 const locked=useRef(false);
 const opciones=carrito.map(p=>({tipo:p.tipo,subcategoria:p.subcategoria,medida_cm:p.medidaCm,cantidad:p.cantidad,mascota:p.conMascota,accesorios:p.llaveros.length,figura_llavero:p.figuraLlavero,base:p.base,sellado:p.sellado}));
 const params=JSON.stringify({opciones,municipio:envio.codigoMunicipio,area:envio.areaEntrega,codigo:descuento});
 const fotos=carrito.reduce((n,p)=>n+p.fotos.length,0);
 const valid=carrito.length<=8&&fotos<=8&&carrito.reduce((n,p)=>n+p.llaveros.length,0)<=24&&carrito.every(p=>p.fotos.length>=1&&p.fotos.length<=4);
 useEffect(()=>{let active=true;setBusy(true);setError('');solicitudWeb('cotizar',JSON.parse(params)).then(d=>{if(active)setQuote(d.cotizacion)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)});return()=>{active=false}},[params]);
 async function enviar(e){
  e.preventDefault();if(locked.current||!quote||!contact.consentimiento||!valid)return;
  locked.current=true;setBusy(true);setError('');
  try{
   if(!started){
    setProgreso('Preparando las fotografías…');
    // Comprobar todos los archivos antes de enviar información personal.
    for(const p of carrito)for(const f of p.fotos)await comprimirWebp(f);
    const detalles=carrito.map(p=>({descripcion:p.descripcion||'',herraje:p.herrajeFigura||'',forma:p.formaFigura||'',regalo:p.esRegalo,para:p.regaloPara||'',mensaje:p.regaloMensaje||'',fotos:p.fotos.length,accesorios:p.llaveros.map(a=>({nombre:a.nombre,cordon:a.cordon,cinta:a.cinta,letras:a.letras,herraje:a.herraje,forma:a.forma||''}))}));
    const d=await solicitudWeb('iniciar',{...JSON.parse(params),esperada:quote,plan,datos:{...contact,fecha:fecha||'',detalles}});
    if(!d.iniciada){setQuote(d.cotizacion);setError('Cambió el precio vigente. Revisa el nuevo total y confirma de nuevo.');return}
    setStarted(true);
   }
   const estado=await solicitudWeb('estado');
   if(['recibida','registrada'].includes(estado.estado)){setDone(estado);onCompleted?.();return}
   for(const f of estado.fotos.filter(f=>f.estado!=='lista')){
    setProgreso('Enviando foto '+f.numero+' de figura '+f.posicion+'…');
    await solicitudWeb('subir',{pos:f.posicion,num:f.numero},await comprimirWebp(carrito[f.posicion-1].fotos[f.numero-1]));
   }
   setDone(await solicitudWeb('finalizar'));onCompleted?.();
  }catch(e){setError(e.message+' Si la solicitud ya se inició, puedes retomar las fotos desde el mismo enlace.')}
  finally{locked.current=false;setBusy(false);setProgreso('')}
 }
 if(done)return <SolicitudRecibida data={done}/>;
 return <div className="aj-checkout-test"><h4>Confirma los datos de tu encargo</h4><p className="flujo-nota">Envía tu solicitud al taller sin realizar cobros. Se confirmarán disponibilidad, cobertura y fecha.</p>
 {quote&&<div className="carrito-resumen"><p>Productos: {dinero(quote.subtotal_cop)}</p>{quote.descuento_cop>0&&<p>Descuento: −{dinero(quote.descuento_cop)}</p>}<p>Envío · Zona {quote.zona}: {quote.envio_cop?dinero(quote.envio_cop):'Gratis'}</p><div className="carrito-total-final"><span>Total verificado</span><strong>{dinero(quote.total_cop)}</strong></div><small>{quote.municipio}, {quote.departamento}</small></div>}
 {!valid&&<p role="alert">Para esta recepción privada, adjunta entre una y cuatro fotos por figura y máximo ocho fotos y 24 accesorios por pedido. Solo JPG, PNG o WebP.</p>}
 <InformacionComercial consultar/>
 <form onSubmit={enviar} className="envio-form">
  <fieldset disabled={busy||started} style={{display:'grid',gap:10,border:'1px solid #ddd0c8',borderRadius:10,padding:12}}>
   <legend>Datos de contacto y envío</legend>
   {[['nombre','Nombre y apellido','text',180,true],['celular','Celular / WhatsApp','tel',25,true],['email','Correo electrónico (opcional)','email',254,false],['direccion','Dirección completa','text',450,true],['barrio','Barrio o vereda (opcional)','text',150,false]].map(([k,l,t,m,r])=><label key={k}><span>{l}</span><input type={t} value={contact[k]} maxLength={m} required={r} onChange={e=>setContact(v=>({...v,[k]:e.target.value}))}/></label>)}
   <label><span>Forma de pago que prefieres (sin cobrar ahora)</span><select value={plan} onChange={e=>setPlan(e.target.value)}><option value="anticipo">Anticipo del 50 %</option><option value="completo">Pago completo</option></select></label>
   <label style={{display:'flex',gap:10,alignItems:'flex-start'}}><input type="checkbox" checked={contact.consentimiento} required onChange={e=>setContact(v=>({...v,consentimiento:e.target.checked}))}/><small>Autorizo a Ajá Studio a usar estos datos y las fotos que adjunto para gestionar mi encargo, contactarme y coordinar el envío. Las fotos se guardan de forma privada en Cloudinary; el taller conserva los datos del pedido y su registro en Supabase y Google Sheets. Puedes solicitar acceso, corrección o supresión a Ajá Studio por <a href="https://wa.me/573202651103" target="_blank" rel="noopener noreferrer">WhatsApp</a>, según las obligaciones aplicables. Declaro tener autorización para compartir fotos de otras personas. La solicitud no supone un cobro.</small></label>
  </fieldset>
  {error&&<p role="alert" className="pedido-estado">{error}</p>}{progreso&&<p role="status">{progreso}</p>}
  <button className="cotizador-agregar" type="submit" disabled={busy||!quote||!valid||!contact.consentimiento}>{busy?'Procesando…':started?'Reintentar fotografías':'Enviar solicitud privada →'}</button>
  {!started&&<button className="llavero-agregar" type="button" onClick={onBack} disabled={busy}>Volver al carrito</button>}
 </form></div>
}
