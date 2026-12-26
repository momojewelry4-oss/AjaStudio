import {useRef,useState,useEffect} from 'react';
import {partes,tarjetas,memoria} from './preguntasEtapa.mjs';
import {pasos,etiqueta,unicos} from '../nombres.mjs';
import {estiloPasos} from '../mesa.mjs';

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
 const host=useRef(null),d=useRef(null),volver=useRef(null);
 const [modo,setModo]=useState(''),[grupo,setGrupo]=useState(datos?.grupo||''),[listo,setListo]=useState(false);
 useEffect(()=>{
  if(!datos)return;
  d.current=structuredClone(datos);
  const root=host.current.shadowRoot||host.current.attachShadow({mode:'open'});
  const view=html=>{root.innerHTML=estiloPasos+html+'<p role="alert"></p>'};
  function inicio(){
   view('<button type="button" id="yes">Preparar preguntas por nombre</button>');
   root.querySelector('#yes').onclick=()=>pasos(d.current,root,view,inicio,(back,edit)=>{
    volver.current={back,edit};setModo('');setListo(true)
   })
  }
  inicio()
 },[JSON.stringify(datos)]);
 const ms=d.current?.miembros||[];
 function retroceder(key){setListo(false);volver.current[key]()}
 return <section className="t-panel">
  <h3>Preguntas para las tarjeticas</h3>
  <p className="t-note">Estos datos solo preparan mensajes para WhatsApp. Guarda las respuestas definitivas en el pedido.</p>
  <Copiar label="Invitación" texto={tarjetas}/>
  <Copiar label="Pedir nombres" texto="¿Qué nombre o apodo ponemos en cada figura? Si se repite una persona o un peludito, dime en cuáles aparece. 🧡"/>
  <Copiar label="Destinatarios" texto="¿Qué nombre ponemos en cada sobre? Si pediste varias copias iguales para la misma persona, las agrupamos en un solo sobre."/>
  <Copiar label="Consultar si es en memoria"  texto={memoria}/>
  {!datos&&<p>Revisa las cantidades de las creaciones.</p>}
  <div hidden={listo||!datos}><div ref={host}/></div>
  {listo&&<><p>{unicos(ms).map(i=><strong key={i}>{etiqueta(ms,i)}{ms[i].memoria?' · En su memoria':''}<br/></strong>)}</p>
   <button type="button" className="t-text" onClick={()=>retroceder('edit')}>Editar nombres</button>
   <button type="button" className="t-text" onClick={()=>retroceder('back')}>Volver</button>
   <label>Preguntas para<select value={modo} onChange={e=>setModo(e.target.value)}><option value="">Elige la versión</option><option value="historia">Versión completa</option><option value="breve">Versión corta sin regalo</option><option value="regalo">Regalo sorpresa con dedicatoria</option></select></label>
   {modo==='historia'&&ms.filter(m=>m.tipo==='persona').length>=2&&<label>Tipo de registro<select value={grupo} onChange={e=>setGrupo(e.target.value)}>{['Familia','Grupo','Amistades',...(ms.length===2?['Pareja']:[])].map(x=><option key={x}>{x}</option>)}</select></label>}
   {modo&&partes({...d.current,grupo,breve:modo==='breve'},modo==='regalo').map(([label,texto],i)=><Copiar key={i} label={label} texto={texto}/>)}
  </>}
 </section>
}
