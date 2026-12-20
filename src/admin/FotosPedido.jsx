import {useState,useRef,useEffect} from 'react';
import {DEMO,supabase} from './cliente';
const categorias={referencia:'Referencia',avance:'Avance de producción',terminada:'Figura terminada',comprobante:'Comprobante'};
import {comprimirWebp} from '../comprimirWebp';
export {comprimirWebp} from '../comprimirWebp';
const dataUrl=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(b)});
export default function FotosPedido({pedido,media,onChange}){
 const [categoria,setCategoria]=useState('referencia'),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[err,setErr]=useState(''),[viendo,setViendo]=useState({});
 const input=useRef(null);
 const lista=media.filter(m=>m.pedido_id===pedido.id);
 async function subir(e){
  const files=[...e.target.files];e.target.value='';if(!files.length||busy)return;
  if(files.length>6){setErr('Elige máximo seis fotos cada vez.');return}
  setBusy(true);setErr('');setMsg('');
  let count=0;
  try{
   for(const file of files){
    const b=await comprimirWebp(file);
    if(DEMO){await onChange({id:crypto.randomUUID(),pedido_id:pedido.id,categoria,etapa:pedido.estado,url:await dataUrl(b),bytes:b.size,original:file.size});}
    else{
     const form=new FormData();form.append('pedido',pedido.id);form.append('categoria',categoria);form.append('archivo',b,'foto.webp');
     const {data,error}=await supabase.functions.invoke('aja-media',{body:form});
     if(error||!data?.id)throw Error('No se pudo guardar en Cloudinary. Verifica que la función privada aja-media esté desplegada y configurada.');
     await onChange();
    }
    count++;
   }
   setMsg(count+' foto(s) '+(DEMO?'simuladas en esta sesión':'guardadas de forma privada')+'.');
  }catch(e){setErr((count?count+' guardadas antes del error. ':'')+e.message)}finally{setBusy(false)}
 }
 async function ver(m){
  if(m.url){setViendo(v=>({...v,[m.id]:m.url}));return}
  setErr('');
  try{const {data,error}=await supabase.functions.invoke('aja-media',{body:{accion:'ver',media_id:m.id}});if(error||!data?.url)throw Error('No se pudo obtener el enlace temporal.');setViendo(v=>({...v,[m.id]:data.url}));}
  catch(e){setErr(e.message)}
 }
 return <div className="t-producto t-fotos"><h3>Fotografías del pedido</h3>
 <p className="t-note">JPG, PNG o WebP. Conversión automática a WebP (hasta 1600 px y 600 KB). {DEMO?'Las fotos de prueba no salen de tu navegador.':'Los archivos van a Cloudinary, no a la base de datos.'}</p>
 <div className="t-photo-controls"><label>Tipo de fotografía<select value={categoria} onChange={e=>setCategoria(e.target.value)}>{Object.entries(categorias).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><input ref={input} aria-label="Elegir fotografías" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={subir}/></div>
 {err&&<p className="t-alert" role="alert">{err}</p>}{msg&&<p className="t-toast" role="status">{msg}</p>}
 {lista.length>0&&<div className="t-photos-grid">{lista.map(m=><div key={m.id} className="t-photo-tile">{(m.url||viendo[m.id])?<img src={m.url||viendo[m.id]} alt={categorias[m.categoria]} onError={()=>{setViendo(v=>({...v,[m.id]:null}));if(!m.url)setErr('El enlace expiró. Vuelve a abrir la foto.')}}/>:<button type="button" className="t-outline" onClick={()=>ver(m)}>Ver foto privada</button>}<small>{categorias[m.categoria]}{m.bytes?' · '+Math.ceil(m.bytes/1024)+' KB':''}</small>{!DEMO&&viendo[m.id]&&<button type="button" className="t-text" onClick={()=>ver(m)}>Renovar enlace</button>}</div>)}</div>}
 </div>
}

export function FotoMiniatura({media}){
 const [url,setUrl]=useState('');const ref=useRef(null);
 useEffect(()=>{
  if(!media?.id||DEMO)return;
  let alive=true,observer=null;
  const cargar=async()=>{try{const {data,error}=await supabase.functions.invoke('aja-media',{body:{accion:'ver',media_id:media.id}});if(alive&&!error&&data?.url)setUrl(data.url)}catch{}};
  if(typeof IntersectionObserver==='undefined')cargar();else{observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();cargar()}},{rootMargin:'80px'});if(ref.current)observer.observe(ref.current);}
  return()=>{alive=false;observer?.disconnect()};
 },[media?.id]);
 return <div ref={ref} className="t-photo-thumb">{url?<img src={url} alt="Fotografía privada de la creación" loading="lazy" onError={()=>setUrl('')}/>:<div className="t-photo-empty">✿<small>{media?'Ver fotografía privada':'Sin fotografía'}</small></div>}</div>;
}
