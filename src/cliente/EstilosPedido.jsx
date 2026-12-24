import {useEffect,useRef,useState} from 'react';
import {seguimiento} from './api';
import './estilos.css';

const titulo=p=>p.linea==='personalizada'?'Creación personalizada':p.tipo||'Figura individual';

function Referencia({estilos,producto,editable,guardar,ocupado}){
 const confirmado=estilos.find(e=>e.id===producto.estilo_artistico);
 const [elegido,setElegido]=useState('');
 useEffect(()=>setElegido(producto.estilo_artistico||''),[producto.estilo_artistico]);
 const puedeElegir=editable&&!confirmado;
 return <fieldset className="aja-estilos-ref" disabled={!puedeElegir||ocupado}>
  <legend>{titulo(producto)}{producto.medida_cm!=null?' · '+Number(producto.medida_cm)+' cm':''}{producto.cantidad>1?' × '+producto.cantidad:''}</legend>
  <p className="aja-estilos-sub">Referencia {producto.posicion}{producto.descripcion?' · '+producto.descripcion:''}</p>
  {confirmado?<div className="aja-estilos-confirmado" role="status">
    <span className="aja-estilos-foto" aria-hidden="true" style={{backgroundPosition:confirmado.pos+' 50%'}}/>
    <div>
     <p className="aja-estilos-guardado">✓ Estilo confirmado: {confirmado.nombre}</p>
     <p className="aja-estilos-fijo">Tu elección es definitiva y no se puede cambiar.</p>
    </div>
   </div>:<>
   <div className="aja-estilos-grid">
    {estilos.map(e=><label key={e.id} className={'aja-estilos-opcion'+(elegido===e.id?' elegida':'')}>
     <input type="radio" name={'estilo-'+producto.id} value={e.id} checked={elegido===e.id} onChange={()=>setElegido(e.id)}/>
     <span className="aja-estilos-foto" aria-hidden="true" style={{backgroundPosition:e.pos+' 50%'}}/>
     <span>{e.nombre}</span>
    </label>)}
   </div>
   {puedeElegir?<><p className="aja-estilos-aviso">Importante: una vez que confirmes tu estilo, no podrás cambiarlo.</p>
    <button type="button" className="pay-button aja-estilos-save" disabled={ocupado||!elegido} onClick={()=>guardar(producto.id,elegido)}>{ocupado?'Confirmando…':'Confirmar estilo definitivo'}</button>
   </>:<p className="aja-estilos-fijo">La selección de esta referencia está cerrada.</p>}
  </>}
 </fieldset>;
}

export default function EstilosPedido({token,revision}){
 const [info,setInfo]=useState(null),[error,setError]=useState(''),[ocupado,setOcupado]=useState(false);
 const version=useRef(0),lock=useRef(false);
 useEffect(()=>{
  let activo=true;
  const v=++version.current;
  setError('');setInfo(null);
  seguimiento('estilos',{token}).then(r=>{if(activo&&version.current===v)setInfo(r)}).catch(()=>{if(activo&&version.current===v)setError('No pudimos consultar los estilos. Actualiza tu pedido para intentarlo de nuevo.')});
  return()=>{activo=false};
 },[token,revision]);
 async function guardar(id,estilo){
  if(lock.current)return;
  lock.current=true;setOcupado(true);setError('');
  ++version.current;
  try{
   const r=await seguimiento('elegir_estilo',{token,producto_id:id,estilo});
   setInfo(r);
   if(r.conflicto_estilo)setError('Esta referencia ya tiene un estilo confirmado. Tu elección original se conserva y no se puede cambiar.');
  }catch(e){
   setError(e.message);
   try{setInfo(await seguimiento('estilos',{token}))}catch{/* Conserva el estado y avisa del error. */}
  }finally{lock.current=false;setOcupado(false)}
 }
 if(!info&&!error)return null;
 if(info?.estado==='no_aplica')return null;
 const estilos=info?.estilos||[];
 const porElegir=info?.estado==='disponible'&&info.editable&&info.productos.some(p=>!estilos.some(e=>e.id===p.estilo_artistico));
 return <section className="pay-card pay-followup aja-estilos" style={info?.lamina?{"--aja-lamina":"url("+info.lamina+")"}:{}}>
  <h2 className="pay-section-title">{info?.estado==='disponible'&&!porElegir?'Estilo de tu creación':'Elige el estilo de tu creación'}</h2>
  {info?.estado==='pendiente_pago'?<p className="pay-small">Con Bre-B podrás elegir el estilo en cuanto envíes el comprobante. Con Mercado Pago se habilita al confirmarse el anticipo o el pago completo.</p>:info?.estado==='disponible'&&<>
   {porElegir&&<p className="pay-small">¿Cómo quieres que se vea tu mini? Elige tu estilo favorito para cada referencia.</p>}
   {info.productos.map(p=><Referencia estilos={estilos} key={p.id} producto={p} editable={info.editable} guardar={guardar} ocupado={ocupado}/>)}
   <p className="aja-estilos-nota">Imágenes de referencia. Tu figura conservará tus rasgos y detalles personalizados.</p>
  </>}
  {error&&<p role="alert" className="pay-warning">{error}</p>}
 </section>;
}
