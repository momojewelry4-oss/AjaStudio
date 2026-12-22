import {useEffect,useRef,useState} from 'react';
import {solicitudWeb} from './solicitudWebApi.js';
import {comprimirWebp} from './comprimirWebp.js';
import {CamposDireccionAdicionales,extrasEnvioVacios,unirDireccion} from './DatosEnvio';
import DocumentoEnvio,{documentoVacio,documentoValido,normalizarDocumento} from './DocumentoEnvio';
import InformacionComercial from './InformacionComercial';
import {dinero} from './promo.js';
const enlacePago=()=>new URL('pago.html'+location.hash,location.href).href;
async function finalizarCompra(){
 await solicitudWeb('finalizar');
 // La función existente devuelve «recibida»; consultar el estado real tras el registro atómico.
 return await solicitudWeb('estado');
}
function avanzarPago(data){
 if(data?.estado==='registrada') location.assign(enlacePago());
}
export function SolicitudRecibida({data}){
 const registrada=data.estado==='registrada';
 return <div className="pedido-estado" role="status"><h4>{registrada?'¡Tu pedido está registrado!':'¡Solicitud recibida!'}</h4><p>Tu referencia: <strong>{data.referencia}</strong></p><p>{registrada?'Continúa al pago de tu pedido. Selecciona Mercado Pago o Bre-B. Podrás consultar el avance y el saldo desde Mi pedido con tu código privado.':'Tu encargo necesita confirmar algún detalle, fecha, cobertura o disponibilidad de cobros. No se realizó ningún cobro.'}</p><a className="cotizador-agregar" style={{display:'block',textAlign:'center'}} href={enlacePago()}>{registrada?'Ir al pago de mi pedido →':'Consultar mi pedido'}</a>{!registrada&&<p>Cuando esté confirmado podrás pagar desde ese mismo enlace.</p>}</div>;
}
export function ContinuarFotos({estado,onDone}){
 const [pendientes,setPendientes]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progreso,setProgreso]=useState('');
 const lock=useRef(false);
 async function enviar(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const actual=await solicitudWeb('estado');
   if(['recibida','registrada'].includes(actual.estado)){onDone(actual);avanzarPago(actual);return}
   for(const f of actual.fotos.filter(x=>x.estado!=='lista')){
    const file=pendientes[f.posicion+'-'+f.numero];if(!file)throw Error('Selecciona la foto '+f.numero+' de la figura '+f.posicion+'.');
    setProgreso('Guardando foto '+f.numero+' de figura '+f.posicion+'…');
    await solicitudWeb('subir',{pos:f.posicion,num:f.numero},await comprimirWebp(file));
   }
   const final=await finalizarCompra();onDone(final);avanzarPago(final);
  }catch(e){setError(e.message)}finally{lock.current=false;setBusy(false)}
 }
 return <div className="pedido-estado"><h4>Completa las fotografías faltantes</h4><p>Tu referencia: {estado.referencia}. Tus datos ya quedaron guardados de forma privada; no dupliques el pedido.</p>
 {estado.fotos.filter(x=>x.estado!=='lista').map(f=><label className="campo-completo" key={f.posicion+'-'+f.numero}>Figura {f.posicion} · referencia {f.numero}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>setPendientes(v=>({...v,[f.posicion+'-'+f.numero]:e.target.files[0]}))}/></label>)}
 {error&&<p role="alert">{error}</p>}{progreso&&<p role="status">{progreso}</p>}<button className="cotizador-agregar" type="button" disabled={busy} onClick={enviar}>{busy?'Subiendo…':'Completar pedido'}</button></div>
}
export default function SolicitudWebCheckout({carrito,envio,descuento,fecha,porCotizar=false,fechaTentativa=false,onBack,onCompleted}){
 const [quote,setQuote]=useState(null),[plan,setPlan]=useState('anticipo'),[busy,setBusy]=useState(true),[error,setError]=useState(''),[progreso,setProgreso]=useState(''),[started,setStarted]=useState(false),[done,setDone]=useState(null);
 const [contact,setContact]=useState({nombre:'',celular:'',email:'',direccion:'',barrio:'',consentimiento:false});
 const [extras,setExtras]=useState({...extrasEnvioVacios});
 const [documento,setDocumento]=useState({...documentoVacio});
 const locked=useRef(false);
 const opciones=carrito.map(p=>({tipo:p.tipo,subcategoria:p.subcategoria,medida_cm:p.medidaCm,cantidad:p.cantidad,mascota:p.conMascota,accesorios:p.llaveros.length,figura_llavero:p.figuraLlavero,base:p.base,sellado:p.sellado}));
 const params=JSON.stringify({opciones,municipio:envio.codigoMunicipio,area:envio.areaEntrega,codigo:descuento});
 const directo=!porCotizar&&quote?.area==='urbana'&&Number(quote?.zona)!==4&&carrito.reduce((n,p)=>n+p.cantidad*(p.tipo==='personas'&&p.subcategoria==='Parejitas'?2:1),0)<=8;
 const fotos=carrito.reduce((n,p)=>n+p.fotos.length,0);
 const valid=carrito.length<=8&&fotos<=8&&carrito.reduce((n,p)=>n+p.llaveros.length,0)<=24&&carrito.every(p=>p.fotos.length>=1&&p.fotos.length<=4);
 useEffect(()=>{let active=true;setBusy(true);setError('');solicitudWeb('cotizar',JSON.parse(params)).then(d=>{if(active)setQuote(d.cotizacion)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)});return()=>{active=false}},[params]);
 async function enviar(e){
  e.preventDefault();if(locked.current||!quote||!contact.consentimiento||!valid)return;
  if(!documentoValido(documento)){setError('Completa el documento y el nombre de quien recibe.');return}
  const direccionCompleta=unirDireccion(contact.direccion,extras);
  if(direccionCompleta.length>450){setError('La dirección y sus indicaciones son demasiado largas. Acórtalas un poco (máximo 450 caracteres en total).');return}
  if(extras.celularDestinatario.trim()&&!/^[+]?[0-9 ()-]{7,25}$/.test(extras.celularDestinatario.trim())){setError('Revisa el teléfono del destinatario.');return}
  locked.current=true;setBusy(true);setError('');
  try{
   if(!started){
    setProgreso('Preparando las fotografías…');
    // Comprobar todos los archivos antes de enviar información personal.
    for(const p of carrito)for(const f of p.fotos)await comprimirWebp(f);
    const detalles=carrito.map(p=>({descripcion:p.descripcion||'',herraje:p.herrajeFigura||'',forma:p.formaFigura||'',regalo:p.esRegalo,para:p.regaloPara||'',mensaje:p.regaloMensaje||'',fotos:p.fotos.length,accesorios:p.llaveros.map(a=>({nombre:a.nombre,cordon:a.cordon,cinta:a.cinta,letras:a.letras,herraje:a.herraje,forma:a.forma||''}))}));
    const d=await solicitudWeb('iniciar',{...JSON.parse(params),esperada:quote,plan,datos:{...contact,direccion:direccionCompleta,documento_envio:normalizarDocumento(documento),fecha:fecha||'',detalles,pago_directo:directo}});
    if(!d.iniciada){setQuote(d.cotizacion);setError('Cambió el precio vigente. Revisa el nuevo total y confirma de nuevo.');return}
    setStarted(true);
   }
   const estado=await solicitudWeb('estado');
   if(['recibida','registrada'].includes(estado.estado)){setDone(estado);onCompleted?.();avanzarPago(estado);return}
   for(const f of estado.fotos.filter(f=>f.estado!=='lista')){
    setProgreso('Enviando foto '+f.numero+' de figura '+f.posicion+'…');
    await solicitudWeb('subir',{pos:f.posicion,num:f.numero},await comprimirWebp(carrito[f.posicion-1].fotos[f.numero-1]));
   }
   const final=await finalizarCompra();setDone(final);onCompleted?.();avanzarPago(final);
  }catch(e){setError(e.message+' Si la solicitud ya se inició, puedes retomar las fotos desde el mismo enlace.')}
  finally{locked.current=false;setBusy(false);setProgreso('')}
 }
 if(done)return <SolicitudRecibida data={done}/>;
 return <div className="aj-checkout-test"><h4>Confirma los datos de tu encargo</h4><p className="flujo-nota">Completa tus datos y continúa al pago. El precio se comprueba antes de registrar el pedido; si hay entrega rural, cantidad especial o precio por confirmar, te solicitaremos confirmación sin cobrar.</p>
 {quote&&<div className="carrito-resumen"><p>Productos: {dinero(quote.subtotal_cop)}</p>{quote.descuento_cop>0&&<p>Descuento: −{dinero(quote.descuento_cop)}</p>}<p>Envío · Zona {quote.zona}: {quote.envio_cop?dinero(quote.envio_cop):'Gratis'}</p><div className="carrito-total-final"><span>Total verificado</span><strong>{dinero(quote.total_cop)}</strong></div><small>{quote.municipio}, {quote.departamento}</small></div>}
 {!valid&&<p role="alert">Para tu pedido, adjunta entre una y cuatro fotos por figura y máximo ocho fotos y 24 accesorios por pedido. Solo JPG, PNG o WebP.</p>}
 {fechaTentativa&&<p role="status" className="pedido-estado">Intentaremos tenerlo para la fecha que elegiste. Si no alcanzamos, se mantiene la fecha estimada de preparación. El envío toma tiempo adicional.</p>}
 {quote&&!directo&&<p className="pedido-estado">Los pedidos con entrega rural o más de ocho figuras necesitan revisión. No se pedirá pago hasta confirmar.</p>}
 <InformacionComercial consultar/>
 <form onSubmit={enviar} className="envio-form">
  <fieldset disabled={busy||started} style={{display:'grid',gap:10,border:'1px solid #ddd0c8',borderRadius:10,padding:12}}>
   <legend>Datos del pedido</legend>
   <div className="envio-documento">
    <strong>Contacto de quien compra</strong>
    {[['nombre','Nombre y apellido','text',180,true],['celular','Celular / WhatsApp','tel',25,true],['email','Correo electrónico (opcional)','email',254,false]].map(([k,l,t,m,r])=><label key={k}><span>{l}</span><input type={t} value={contact[k]} maxLength={m} required={r} onChange={e=>setContact(v=>({...v,[k]:e.target.value}))}/></label>)}
   </div>
   <div className="envio-documento">
    <strong>Datos de envío · destinatario</strong>
    <p>La transportadora necesita los datos de quien recibe. No solicitamos fotos del documento.</p>
    <DocumentoEnvio value={documento} onChange={setDocumento} required nombreSugerido={contact.nombre}/>
    {contact.nombre.trim()&&<button type="button" className="llavero-agregar" onClick={()=>setDocumento(d=>({...d,nombre:contact.nombre}))}>Recibo yo · usar mi nombre</button>}
    <label><span>Celular de contacto para la entrega</span><input type="tel" value={contact.celular} readOnly aria-label="Celular de contacto para la entrega"/></label>
    <div className="envio-destino-resumen">
     <label><span>Departamento</span><input value={quote?.departamento||envio.departamento||''} readOnly/></label>
     <label><span>Ciudad o municipio</span><input value={quote?.municipio||envio.ciudad||''} readOnly/></label>
     <small>{envio.areaEntrega==='rural'?'Entrega rural / vereda':'Entrega urbana'}. Para cambiar el destino, vuelve al carrito.</small>
    </div>
    {[['direccion','Dirección completa',450,true],['barrio','Barrio o vereda',150,envio.areaEntrega==='rural']].map(([k,l,m,r])=><label key={k}><span>{l}{r?' *':' (opcional)'}</span><input type="text" value={contact[k]} minLength={k==='direccion'?5:undefined} maxLength={m} required={r} onChange={e=>setContact(v=>({...v,[k]:e.target.value}))}/></label>)}
    <CamposDireccionAdicionales value={extras} onChange={setExtras}/>
   </div>
   <label><span>¿Cuánto deseas pagar?</span><select value={plan} onChange={e=>setPlan(e.target.value)}><option value="anticipo">Anticipo del 50 %</option><option value="completo">Pago completo</option></select></label>
   <label style={{display:'flex',gap:10,alignItems:'flex-start'}}><input type="checkbox" checked={contact.consentimiento} required onChange={e=>setContact(v=>({...v,consentimiento:e.target.checked}))}/><small>Autorizo a Ajá Studio a usar estos datos y las fotos que adjunto para gestionar mi encargo, contactarme y coordinar el envío, incluyendo el documento de quien recibe, que solo se conserva en el registro privado del pedido y se utiliza para la transportadora. Las fotos se guardan de forma privada en Cloudinary; el taller conserva los datos del pedido en Supabase y su historial comercial en Google Sheets, sin el documento de identificación. Puedes solicitar acceso, corrección o supresión a Ajá Studio por <a href="https://wa.me/573202651103" target="_blank" rel="noopener noreferrer">WhatsApp</a>, según las obligaciones aplicables. Declaro tener autorización para compartir fotos de otras personas. La producción comienza con el pago confirmado. La fecha de preparación es estimada desde ese momento; el transporte depende de la cobertura. No se realizará ningún cobro hasta que elijas y confirmes el medio de pago.</small></label>
  </fieldset>
  {error&&<p role="alert" className="pedido-estado">{error}</p>}{progreso&&<p role="status">{progreso}</p>}
  <button className="cotizador-agregar" type="submit" disabled={busy||!quote||!valid||!contact.consentimiento}>{busy?'Procesando…':started?'Reintentar fotografías':directo?'Continuar al pago →':'Enviar para confirmar →'}</button>
  {!started&&<button className="llavero-agregar" type="button" onClick={onBack} disabled={busy}>Volver al carrito</button>}
 </form></div>
}
