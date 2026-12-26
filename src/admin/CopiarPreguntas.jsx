import {useRef,useState} from 'react';
import {partes,tarjetas,memoria} from './preguntasEtapa.mjs';
import {titulo,resumen} from '../integrantes.mjs';

function Copia({texto,label}){
 const [edit,setEdit]=useState(texto),[mostrar,ver]=useState(false),[aviso,avisar]=useState('');
 const box=useRef(null);
 async function copiar(){
  try{
   await navigator.clipboard.writeText(edit);
   avisar('¡Copiado! Pégalo en WhatsApp.');
  }catch{
   ver(true);avisar('Seleccionamos el texto. Usa Ctrl + C o mantén pulsado y elige Copiar.');
   requestAnimationFrame(()=>{box.current?.focus();box.current?.select()});
  }
 }
 return <div style={{margin:'8px 0 12px',width:'100%',minWidth:0}}>
  <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'}}>
   <button type="button" className="t-outline" onClick={copiar} disabled={!edit.trim()}>Copiar · {label}</button>
   <button type="button" className="t-text" aria-expanded={mostrar} onClick={()=>ver(v=>!v)}>{mostrar?'Ocultar':'Ver y editar'}</button>
  </div>
  {mostrar&&<><textarea ref={box} aria-label={'Mensaje de '+label} rows={Math.min(12,Math.max(4,edit.split('\n').length+1))} style={{width:'100%',boxSizing:'border-box',marginTop:8,resize:'vertical'}} value={edit} onChange={e=>{setEdit(e.target.value);avisar('')}}/>
   <button type="button" className="t-text" onClick={()=>{setEdit(texto);avisar('')}}>Restaurar mensaje</button></>}
  <small role="status" aria-live="polite">{aviso}</small>
 </div>
}
export function Copiar({label,texto}){return <Copia key={texto} label={label} texto={texto}/>}
export function TarjetasChat({datos}){
 const [modo,setModo]=useState('historia'),[h,setH]=useState(false),[indices,setIndices]=useState([]),[grupo,setGrupo]=useState(datos?.grupo||'');
 const ms=(datos?.miembros||[]).map((m,i)=>({...m,memoria:h&&(datos.miembros.length===1||indices.includes(i))}));
 const n=ms.filter(m=>m.tipo==='persona').length;
 const d={miembros:ms,homenaje:h,grupo,breve:modo==='breve'};
 return <section className="t-panel">
  <h3>Preguntas para las tarjeticas</h3>
  <p className="t-note">Copia solo lo que necesites. Estos mensajes son para el chat. Las ediciones del mensaje no se guardan en el pedido. Para regalos sorpresa, usa las respuestas con la plantilla de regalo.</p>
  <Copiar label="Invitación" texto={tarjetas}/><Copiar label="Consultar si es homenaje" texto={memoria}/>
  {datos?<><p><strong>{resumen(ms)}</strong></p>
   <div className="t-manual-grid"><label>Preguntas para<select value={modo} onChange={e=>setModo(e.target.value)}><option value="historia">Su pequeña historia</option><option value="breve">Versión corta sin regalo</option><option value="regalo">Regalo sorpresa con dedicatoria</option></select></label>
   {modo==='historia'&&n>=2&&<label>Tipo de registro<select value={grupo} onChange={e=>setGrupo(e.target.value)}>{['Familia','Grupo','Amistades',...(n===2&&ms.length===2?['Pareja']:[])].map(x=><option key={x}>{x}</option>)}</select></label>}</div>
   <label className="t-check"><input type="checkbox" checked={h} onChange={e=>setH(e.target.checked)}/> Es un homenaje</label>
   {h&&ms.length>1&&<><p>¿A quién recordamos?</p>{ms.map((m,i)=><label className="t-check" key={i}><input type="checkbox" checked={m.memoria} onChange={e=>setIndices(e.target.checked?[...indices,i]:indices.filter(v=>v!==i))}/>{titulo(ms,i)}</label>)}</>}
   {h&&!ms.some(m=>m.memoria)?<p role="status">Marca a quién está dedicado el homenaje.</p>:partes(d,modo==='regalo').map(([label,texto])=><Copiar key={label} label={label} texto={texto}/>)}
  </>:<p>Revisa las cantidades de las creaciones. Se admiten hasta 60 integrantes por registro.</p>}
 </section>
}
