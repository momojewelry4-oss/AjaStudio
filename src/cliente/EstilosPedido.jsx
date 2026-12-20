import {useEffect,useRef,useState} from 'react';
import {seguimiento} from './api';
import './estilos.css';

const estilos=[
 {id:'cumbia',nombre:'Cumbia',pos:'0%'},
 {id:'lulo',nombre:'Lulo',pos:'50%'},
 {id:'cocoa',nombre:'Cocoa',pos:'100%'},
];
const nombreEstilo=id=>estilos.find(e=>e.id===id)?.nombre||'';
const titulo=p=>p.linea==='personalizada'?'Creación personalizada':p.tipo||'Figura individual';

function Referencia({producto,editable,guardar,ocupado}){
 const [elegido,setElegido]=useState(producto.estilo_artistico||'');
 useEffect(()=>setElegido(producto.estilo_artistico||''),[producto.estilo_artistico]);
 return <fieldset className="aja-estilos-ref" disabled={!editable||ocupado}>
  <legend>{titulo(producto)}{producto.medida_cm!=null?' · '+Number(producto.medida_cm)+' cm':''}{producto.cantidad>1?' × '+producto.cantidad:''}</legend>
  <p className="aja-estilos-sub">Referencia {producto.posicion}{producto.descripcion?' · '+producto.descripcion:''}</p>
  <div className="aja-estilos-grid">
   {estilos.map(e=><label key={e.id} className={'aja-estilos-opcion'+(elegido===e.id?' elegida':'')}>
    <input type="radio" name={'estilo-'+producto.id} value={e.id} checked={elegido===e.id} onChange={()=>setElegido(e.id)}/>
    <span className="aja-estilos-foto" aria-hidden="true" style={{backgroundPosition:e.pos+' 50%'}}/>
    <span>{e.nombre}</span>
   </label>)}
  </div>
  {producto.estilo_artistico&&<p className="aja-estilos-guardado">✓ Estilo guardado: {nombreEstilo(producto.estilo_artistico)}</p>}
  {editable&&<button type="button" className="pay-button aja-estilos-save" disabled={ocupado||!elegido||elegido===producto.estilo_artistico} onClick={()=>guardar(producto.id,elegido)}>{ocupado?'Guardando…':'Guardar estilo'}</button>}
 </fieldset>;
}

export default function EstilosPedido({token,revision}){
 const [info,setInfo]=useState(null),[error,setError]=useState(''),[ocupado,setOcupado]=useState(false);
 const version=useRef(0),lock=useRef(false);
 useEffect(()=>{
  let activo=true;
  const v=++version.current;
  setError('');
  seguimiento('estilos',{token}).then(r=>{if(activo&&version.current===v)setInfo(r)}).catch(()=>{if(activo&&version.current===v)setError('No pudimos consultar los estilos. Actualiza tu pedido para intentarlo de nuevo.')});
  return()=>{activo=false};
 },[token,revision]);
 async function guardar(id,estilo){
  if(lock.current)return;
  lock.current=true;setOcupado(true);setError('');
  ++version.current;
  try{setInfo(await seguimiento('elegir_estilo',{token,producto_id:id,estilo}))}
  catch(e){
   setError(e.message);
   try{setInfo(await seguimiento('estilos',{token}))}catch{/* Conserva el estado y avisa del error. */}
  }finally{lock.current=false;setOcupado(false)}
 }
 if(!info&&!error)return null;
 if(info?.estado==='no_aplica')return null;
 return <section className="pay-card pay-followup aja-estilos">
  <h2 className="pay-section-title">Elige el estilo de tu creación</h2>
  {info?.estado==='pendiente_pago'?<p className="pay-small">Cuando confirmemos tu primer pago, podrás escoger entre Cumbia, Lulo y Cocoa.</p>:info?.estado==='disponible'&&<>
   <p className="pay-small">{info.editable?'¿Cómo quieres que se vea tu mini? Elige tu estilo favorito para cada referencia. Puedes cambiarlo hasta que se imprima.':'La selección está cerrada porque tu pedido avanzó en el taller. Si necesitas hacer un cambio, escríbenos.'}</p>
   {info.productos.map(p=><Referencia key={p.id} producto={p} editable={info.editable} guardar={guardar} ocupado={ocupado}/>)}
   <p className="aja-estilos-nota">Imágenes de referencia. Tu figura conservará tus rasgos y detalles personalizados.</p>
  </>}
  {error&&<p role="alert" className="pay-warning">{error}</p>}
 </section>;
}
