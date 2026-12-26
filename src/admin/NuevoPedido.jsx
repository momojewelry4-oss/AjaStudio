import {usePrevision,AvisoFecha} from '../Agenda.jsx';
import {oferta} from '../volumen.mjs';
import {usarVolumen} from '../usarVolumen';
import {calcularEnvio} from '../envios';
import {Copiar,TarjetasChat} from './CopiarPreguntas.jsx';
import {contacto,entrega,documento as pedirDocumento,fecha as pedirFecha,pago as pedirPago,creacion} from './preguntasEtapa.mjs';
import {preparar,resumen} from '../integrantes.mjs';
import {useState,useRef} from 'react';
import {CamposDireccionAdicionales,extrasEnvioVacios,unirDireccion} from '../DatosEnvio';
import {DEPARTAMENTOS,MUNICIPIOS} from '../envios';
import DocumentoEnvio,{documentoVacio,documentoValido,normalizarDocumento} from '../DocumentoEnvio';
import {DEMO,supabase} from './cliente';
import {ajustar,PRECIOS_BASE,PRECIO_LLAVERO_ACCESORIO_ACTUAL} from '../promo';
export const pesos=v=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(Number(v||0));
export const medios={breb:'Bre-B',transferencia:'Transferencia',efectivo:'Efectivo',otro:'Otro medio externo'};
export const canales={web:'Página web',whatsapp:'WhatsApp',instagram:'Instagram',presencial:'Presencial',otro:'Otro'};
const itemNuevo=()=>({key:crypto.randomUUID(),linea:'personas',estilo:'Individual',medida_cm:7.5,cantidad:1,precio:ajustar(PRECIOS_BASE.individualPorCm*7.5),base:true,sellado:'Laca mate',figura_llavero:false,descripcion:'',accesorios:0,precio_accesorio:PRECIO_LLAVERO_ACCESORIO_ACTUAL});
const abonoInicial={monto:0,medio:'breb',referencia:'',verificado:false};
const sugerir=(estilo,cm)=>estilo==='Individual'?ajustar(PRECIOS_BASE.individualPorCm*Number(cm||7.5)):estilo==='Parejita S'?ajustar(PRECIOS_BASE.pareja7_5cm):estilo==='Parejita M'?Math.round((ajustar(PRECIOS_BASE.pareja7_5cm)+(ajustar(PRECIOS_BASE.pareja12cm)-ajustar(PRECIOS_BASE.pareja7_5cm))/3)/1000)*1000:estilo==='Parejita L'?ajustar(PRECIOS_BASE.pareja12cm):estilo==='Bonitos y Gorditos'?ajustar(PRECIOS_BASE.bonitosYGorditos):estilo==='Cabezoncitos'?ajustar(PRECIOS_BASE.cabezoncitos):null;
function CampoPago({pago,setPago,max}){
 const set=(k,v)=>setPago({...pago,[k]:v});
 return <div className="t-manual-grid">
 <label>Monto recibido (COP)<input type="number" min="0" max={max} step="1" required value={pago.monto} onChange={e=>set('monto',e.target.value)}/></label>
 <label>Medio de pago<select value={pago.medio} onChange={e=>set('medio',e.target.value)}>{Object.entries(medios).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
 <label className="t-full">Referencia única del pago<input required minLength={3} maxLength={150} value={pago.referencia} onChange={e=>set('referencia',e.target.value)} placeholder="Número de transacción o referencia del recibo"/></label>
 <label className="t-check t-full"><input type="checkbox" required checked={pago.verificado} onChange={e=>set('verificado',e.target.checked)}/> Confirmo que comprobé el dinero recibido en mi cuenta o caja.</label>
 </div>
}
export default function NuevoPedido({zonas,onSave,onCancel,responsableInicial=""}){
 const req=useRef(crypto.randomUUID());
 const [info,setInfo]=useState({nombre:'',email:'',celular:'',origen:'whatsapp',responsable:responsableInicial,fecha:'',departamento:'',ciudad:'',direccion:'',zona:'',notas:'',plan_pago:'anticipo',descuento:0,envioManual:''});
 const [extras,setExtras]=useState({...extrasEnvioVacios});
 const [documento,setDocumento]=useState({...documentoVacio});
 const [items,setItems]=useState([itemNuevo()]);
 const agenda=usePrevision(DEMO?0:Math.max(0,...items.map(i=>i.linea==='personalizada'?12:i.linea==='mascotas'&&!['Realistas','Peludito adicional'].includes(i.estilo)?6:8)),info.responsable,supabase);
 const [pago,setPago]=useState(abonoInicial);
 const [recibido,setRecibido]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const set=(k,v)=>setInfo(i=>({...i,[k]:v}));
 const cambiar=(key,k,v)=>setItems(prev=>prev.map(p=>{
  if(p.key!==key)return p;
  const a={...p,[k]:v};
  if(k==='estilo'&&/^Parejita /.test(v)){a.medida_cm={'Parejita S':7.5,'Parejita M':9,'Parejita L':12}[v];a.linea='personas'}
  if(k==='estilo'&&v==='Individual')a.linea='personas';
  if(k==='estilo'&&v==='Personalizada')a.linea='personalizada';
  if(k==='estilo'&&['Realistas','Cabezoncitos','Bonitos y Gorditos'].includes(v))a.linea='mascotas';
  if(k==='linea'&&v!==p.linea){a.estilo=v==='mascotas'?'Realistas':v==='personalizada'?'Personalizada':'Individual';a.precio=''}
  if(Number(a.medida_cm)>9)a.figura_llavero=false;
  if(k==='estilo'&&v==='Peludito adicional'){a.linea='mascotas';a.precio='';}
  if(k==='estilo'||k==='medida_cm'){const s=sugerir(a.estilo,a.medida_cm);if(s!==null)a.precio=s;}
  if(k==='figura_llavero'&&v){a.base=false;a.sellado='Resina UV';if(Number(a.medida_cm)>9)a.medida_cm=9;}
  return a;
 }));
 const fichas=preparar(items);
 function sumarPeludito(){
  const pet={...itemNuevo(),linea:'mascotas',estilo:'Peludito adicional',medida_cm:'',precio:'',base:false};
  setItems(prev=>prev.length<20?[...prev,pet]:prev);
 }
 const subtotal=items.reduce((s,p)=>s+Number(p.precio||0)*Number(p.cantidad||0)+Number(p.accesorios||0)*Number(p.precio_accesorio||0),0);
 const v=usarVolumen(),[auto,usarAuto]=useState(true);
 const vol=oferta(items,v.tasas);
 const descuentoReal=auto?vol.automatico:Number(info.descuento||0);
 const base=Math.max(0,subtotal-descuentoReal);
 const destino=(MUNICIPIOS[info.departamento]||[]).find(x=>x.nombre===info.ciudad);
 const [rural,setRural]=useState(false);
 const [zonaManual,fijar]=useState(false);
 const calculo=destino?calcularEnvio({departamento:info.departamento,codigoMunicipio:destino.codigo,areaEntrega:rural?'rural':'urbana'},auto?subtotal:base):null;
 const numZona=zonaManual?info.zona:String(calculo?.zona||info.zona||'');
 const zona=zonas.find(z=>String(z.zona)===numZona);
 const tarifa=zona?(zona.minimo_gratis_cop!=null&&(auto?subtotal:base)>=zona.minimo_gratis_cop?0:Number(zona.tarifa_cop)):0;
 const envio=info.envioManual===''?tarifa:Number(info.envioManual);
 const total=base+envio;
 async function guardar(e){
  e.preventDefault();if(busy)return;setError('');
  if(!info.celular.trim()&&!info.email.trim())return setError('Ingresa al menos un teléfono o correo.');
  if(!numZona && info.envioManual==='')return setError('Selecciona una zona de envío o indica un importe manual (0 si recogerá).');
  if(numZona&&!zona&&info.envioManual==='')return setError('No se encontró esa tarifa. Verifica la zona o ingresa el valor manual.');
  if(auto&&!v.cargado)return setError('Espera a que carguen los porcentajes o elige descuento manual.');
  if(descuentoReal>subtotal)return setError('El descuento supera el subtotal.');
  if(recibido&&(!pago.verificado||Number(pago.monto)<=0||Number(pago.monto)>total))return setError('Revisa el monto y confirma que recibiste el dinero.');
  const hayDocumento=Object.values(documento).some(v=>v.trim());
  if(hayDocumento&&!documentoValido(documento))return setError('Completa los tres datos de identificación o déjalos vacíos si aún no los tienes.');
  const direccionCompleta=unirDireccion(info.direccion,extras);
  if(direccionCompleta.length>1000)return setError('La dirección y sus indicaciones superan los 1000 caracteres.');
  if(extras.celularDestinatario.trim()&&!/^[+]?[0-9 ()-]{7,25}$/.test(extras.celularDestinatario.trim()))return setError('Revisa el teléfono del destinatario.');
  const datos={...info,direccion:direccionCompleta,ciudad:[info.ciudad,info.departamento].filter(Boolean).join(', '),...(hayDocumento?{documento_envio:normalizarDocumento(documento)}:{}),descuento:descuentoReal,envio,zona:numZona||null,municipio:destino?.codigo||null,productos:items.map(({key,...p})=>({...p,medida_cm:p.medida_cm===''?null:p.medida_cm,cantidad:Number(p.cantidad),precio:Number(p.precio),accesorios:Number(p.accesorios),precio_accesorio:Number(p.precio_accesorio)})),pago:recibido?{...pago,monto:Number(pago.monto)}:null};
  setBusy(true);
  try{await onSave(req.current,datos)}catch(e){setError(e.message||'No se pudo guardar. Puedes reintentar.')}finally{setBusy(false)}
 }
 return <form className="t-manual" onSubmit={guardar}>
 <div className="t-section-title"><div><h2>Nuevo pedido</h2><p className="t-note">Copia las preguntas de cada etapa para WhatsApp. Puedes editarlas antes de copiarlas. Nada se envía automáticamente.</p></div><button type="button" className="t-outline" onClick={onCancel} disabled={busy}>Volver</button></div>
 <div className="t-manual-layout"><div className="t-manual-main">
 <section className="t-panel"><h3>Cliente y origen</h3><Copiar label="Nombre y WhatsApp" texto={contacto}/><Copiar label="Fecha y destino" texto={pedirFecha}/><div className="t-manual-grid">
 <label>Nombre del cliente<input required maxLength={180} value={info.nombre} onChange={e=>set('nombre',e.target.value)}/></label>
 <label>Canal<select value={info.origen} onChange={e=>set('origen',e.target.value)}>{Object.entries(canales).filter(([k])=>k!=='web').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Responsable del pedido<select value={info.responsable} onChange={e=>set("responsable",e.target.value)}><option value="">Automático · por turnos</option><option value="sergio">Sergio</option><option value="alejandra">Alejandra</option></select></label>
 <label>Celular<input type="tel" maxLength={40} value={info.celular} onChange={e=>set('celular',e.target.value)}/></label>
 <label>Correo electrónico<input type="email" maxLength={254} value={info.email} onChange={e=>set('email',e.target.value)}/></label>
 </div></section>
 <section className="t-panel"><div className="t-section-title"><h3>Creaciones</h3><button type="button" className="t-outline" disabled={items.length>=20||busy} onClick={()=>setItems(p=>[...p,itemNuevo()])}>+ Otra figura</button></div>
 {items.map((p,i)=><div className="t-item-edit" key={p.key}><div className="t-section-title"><strong>Creación {i+1}</strong>{items.length>1&&<button type="button" className="t-text" onClick={()=>setItems(v=>v.filter(a=>a.key!==p.key))}>Quitar</button>}</div><div className="t-manual-grid">
 <div className="t-full"><Copiar label={items.length>1?"Preguntas de la creación "+(i+1):"Fotos y detalles"} texto={creacion(p,i,items.length)}/></div><label>Tipo<select value={p.linea} onChange={e=>cambiar(p.key,'linea',e.target.value)}><option value="personas">Personas</option><option value="mascotas">Mascotas</option><option value="personalizada">Personalizada</option></select></label>
 <label>Estilo<select value={p.estilo} onChange={e=>cambiar(p.key,'estilo',e.target.value)}>{['Individual','Parejita S','Parejita M','Parejita L','Bonitos y Gorditos','Cabezoncitos','Realistas','Personalizada','Peludito adicional'].map(o=><option key={o}>{o}</option>)}</select></label>
 <label>Tamaño (cm)<input readOnly={p.estilo.startsWith("Parejita ")} type="number" min="3" max={p.figura_llavero?9:30} step=".5" value={p.medida_cm} onChange={e=>cambiar(p.key,'medida_cm',e.target.value)}/></label>
 {p.estilo.startsWith('Parejita ')&&<p className="t-note t-full">Dos personas unidas por pareja. Una argolla o una base compartida.</p>}
 <label>{p.linea==='personalizada'?'Personas juntas (una pieza, precio por persona)':p.estilo.startsWith('Parejita ')?'Parejas unidas':'Cantidad'}<input type="number" required min="1" max="100" step="1" value={p.cantidad} onChange={e=>cambiar(p.key,'cantidad',e.target.value)}/></label>
 <label>{p.estilo==='Peludito adicional'?'Precio del peludito (0 si ya está incluido)':'Precio por figura (COP)'}<input type="number" required min="0" max="100000000" step="1" value={p.precio} onChange={e=>cambiar(p.key,'precio',e.target.value)}/></label>
 <label>Sellado<select disabled={p.figura_llavero} value={p.sellado} onChange={e=>cambiar(p.key,'sellado',e.target.value)}><option>Laca mate</option><option>Resina UV</option></select></label>
 <label className="t-check"><input type="checkbox" disabled={p.figura_llavero} checked={p.base} onChange={e=>cambiar(p.key,'base',e.target.checked)}/> Con base</label>
 <label className="t-check"><input type="checkbox" disabled={Number(p.medida_cm)>9} checked={p.figura_llavero} onChange={e=>cambiar(p.key,'figura_llavero',e.target.checked)}/> Convertir figura en llavero (sin recargo)</label>
 <label>Llaveros personalizados adicionales<input type="number" required min="0" max="100" step="1" value={p.accesorios} onChange={e=>cambiar(p.key,'accesorios',e.target.value)}/></label>
 {Number(p.accesorios)>0&&<label>Precio por accesorio (COP)<input type="number" required min="0" max="100000000" step="1" value={p.precio_accesorio} onChange={e=>cambiar(p.key,'precio_accesorio',e.target.value)}/></label>}
 <label className="t-full">Descripción y detalles<textarea rows="3" maxLength={3000} value={p.descripcion} onChange={e=>cambiar(p.key,'descripcion',e.target.value)} placeholder="Ropa, colores, postura, regalo…"/></label>
 </div></div>)}
 <div className="t-note"><strong>{fichas?'Tarjetas · '+resumen(fichas.miembros):'Revisa las cantidades de las figuras'}</strong>
 <p>Una parejita cuenta como dos personas. Agrega cada peludito una sola vez. Si ya está incluido en el total, escribe 0 en su precio.</p>
 <button type="button" className="t-outline" disabled={items.length>=20||busy} onClick={sumarPeludito}>+ Añadir un peludito al pedido</button></div>
 </section>
 <section className="t-panel"><h3>Entrega</h3><Copiar label="Datos de envío" texto={entrega}/><Copiar label="Documento si lo pide la transportadora" texto={pedirDocumento}/><div className="t-manual-grid"><label>Departamento<select aria-label="Departamento" value={info.departamento} onChange={e=>{fijar(false);setRural(false);setInfo(v=>({...v,departamento:e.target.value,ciudad:'',zona:'',envioManual:''}))}}><option value="">Por confirmar / recogida</option>{DEPARTAMENTOS.map(d=><option key={d}>{d}</option>)}</select></label><label>Ciudad o municipio{info.departamento?<select aria-label="Ciudad o municipio" value={info.ciudad} onChange={e=>{fijar(false);setRural(false);set('zona','');set('envioManual','');set('ciudad',e.target.value)}}><option value="">Selecciona el municipio</option>{MUNICIPIOS[info.departamento].map(m=><option key={m.codigo} value={m.nombre}>{m.nombre}</option>)}</select>:<input aria-label="Ciudad o municipio" maxLength={150} value={info.ciudad} onChange={e=>{fijar(false);setRural(false);set('zona','');set('envioManual','');set('ciudad',e.target.value)}}/>}</label><label>Fecha acordada<input type="date" value={info.fecha} onChange={e=>set('fecha',e.target.value)}/></label><label className="t-full">Dirección<textarea rows="2" maxLength={1000} value={info.direccion} onChange={e=>set('direccion',e.target.value)}/></label><CamposDireccionAdicionales value={extras} onChange={setExtras} incluirBarrio/><label>Área de entrega<select value={rural||destino?.areaNoMunicipalizada?'rural':'urbana'} disabled={!!destino?.areaNoMunicipalizada} onChange={e=>{setRural(e.target.value==='rural');fijar(false);set('envioManual','')}}><option value="urbana">Casco urbano</option><option value="rural">Vereda o rural</option></select></label><label>Zona de envío {zonaManual?'(manual)':'(automática)'}<select value={numZona} onChange={e=>{fijar(true);set('zona',e.target.value)}}><option value="">Seleccionar o indicar importe manual</option>{zonas.map(z=><option key={z.zona} value={z.zona}>{z.nombre}</option>)}</select></label><label>Envío manual (opcional)<input type="number" min="0" max="10000000" step="1" value={info.envioManual} onChange={e=>set('envioManual',e.target.value)} placeholder={String(tarifa)}/></label><div className="t-full"><details><summary>Identificación de quien recibe (opcional al crear)</summary><div className="t-manual-grid"><DocumentoEnvio value={documento} onChange={setDocumento} nombreSugerido={info.nombre}/></div><p className="t-note">Puedes completarlo después en el detalle del pedido. No se envía a Sheets.</p></details></div><label className="t-full">Notas internas del taller<textarea rows="3" maxLength={3000} value={info.notas} onChange={e=>set('notas',e.target.value)}/></label></div></section>
 <section className="t-panel"><h3>Pago</h3>{!recibido&&<Copiar label="Modalidad de pago" texto={pedirPago}/>}<label>Modalidad<select value={info.plan_pago} onChange={e=>set('plan_pago',e.target.value)}><option value="anticipo">Anticipo del 50%</option><option value="completo">Pago completo</option></select></label>
 <label className="t-check"><input type="checkbox" checked={recibido} onChange={e=>{setRecibido(e.target.checked);setPago(abonoInicial)}}/> Ya recibí un pago por fuera de la página</label>{recibido&&<CampoPago pago={pago} setPago={setPago} max={total}/>}
 </section>
 <TarjetasChat key={JSON.stringify([items.map(i=>i.key),fichas])} datos={fichas}/>
 </div><aside className="t-panel t-manual-summary"><h3>Resumen del pedido</h3><AvisoFecha plan={agenda} deseada={info.fecha}/>
 <div className="t-block-row"><span>Creaciones y accesorios</span><b>{pesos(subtotal)}</b></div>
 <label className="t-check"><input type="checkbox" checked={auto} onChange={e=>usarAuto(e.target.checked)}/> Descuento por cantidad</label>
 {auto?<p>{v.cargado?vol.piezas+' piezas · '+vol.porcentaje+' % · −'+pesos(descuentoReal):'Comprueba los descuentos en Precios y envíos'}</p>:<label>Descuento manual (COP)<input type="number" min="0" max={subtotal} step="1" value={info.descuento} onChange={e=>set('descuento',e.target.value)}/></label>}
 <div className="t-block-row"><span>Envío</span><b>{pesos(envio)}</b></div><div className="t-block-row"><b>Total</b><strong>{pesos(total)}</strong></div>
 <div className="t-block-row"><span>{info.plan_pago==='anticipo'?'Anticipo mínimo':'Pago requerido'}</span><b>{pesos(info.plan_pago==='anticipo'?Math.ceil(total/2):total)}</b></div>
 <div className="t-block-row"><span>Saldo</span><b>{pesos(total-(recibido?Number(pago.monto||0):0))}</b></div>
 <p className="t-note">Puedes adjuntar las fotos al pedido después de guardarlo. No se ejecutan cobros automáticos aquí.</p>
 {error&&<p role="alert" className="t-alert">{error}</p>}
 <button className="t-primary t-wide" disabled={busy}>{busy?'Guardando…':'Guardar pedido'}</button>
 </aside></div>
 </form>
}
export function AbonoManual({pedido,saldo,onSave}){
 const [open,setOpen]=useState(false);const [pago,setPago]=useState(abonoInicial);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 if(Number(saldo)<=0||pedido.estado==='cancelada')return null;
 async function save(e){e.preventDefault();if(busy)return;setBusy(true);setError('');try{await onSave({...pago,monto:Number(pago.monto)});setOpen(false);setPago(abonoInicial)}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <div className="t-producto"><button className="t-outline t-wide" type="button" onClick={()=>setOpen(v=>!v)}>{open?'Cancelar registro':'+ Registrar pago recibido'}</button>{open&&<form onSubmit={save} className="t-manual-pay"><CampoPago pago={pago} setPago={setPago} max={saldo}/>{error&&<p role="alert" className="t-alert">{error}</p>}<button className="t-primary" disabled={busy||Number(pago.monto)<=0}>{busy?'Guardando…':'Confirmar registro'}</button></form>}</div>
}
