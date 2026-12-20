import {useEffect,useState} from 'react';
import {seguimiento,etapas} from './api';
import './cliente.css';
const base=['por_confirmar','por_imprimir','impreso','pintando','acabados','embalaje'];
const explicacion={por_confirmar:'El taller está confirmando los datos y el pago de tu encargo.',por_imprimir:'Tu creación está en la cola de impresión.',impreso:'Tu figura ya está impresa.',pintando:'Estamos pintando tu figura a mano.',acabados:'Estamos cuidando los últimos detalles.',embalaje:'Estamos preparando tu figura para el envío.',esperando_pago:'Tu pedido está a la espera de la confirmación del saldo.',enviada:'Tu pedido ya salió del taller.',entregada:'Tu creación llegó a su destino.'};
export default function SeguimientoPedido({estado,saldo,token,revision}){
 const [media,setMedia]=useState(null),[err,setErr]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let active=true;setErr('');setMedia(null);seguimiento('fotos',{token}).then(d=>{if(active)setMedia(d)}).catch(()=>{if(active)setErr('No se pudieron consultar las fotografías. Puedes reintentar.')});return()=>{active=false}},[token,estado,revision,refresh]);
 const pasos=[...base,...(estado==='esperando_pago'?['esperando_pago']:[]),'enviada','entregada'];
 const actual=pasos.indexOf(estado);
 return <section className="cliente-seguimiento" aria-label="Progreso de tu pedido">
 <h2>Así va tu creación</h2>
 <div className="cliente-etapa"><strong>{etapas[estado]||'En revisión'}</strong><p>{estado==='cancelada'?'Este pedido fue cancelado. Si tienes dudas, contacta con el taller.':explicacion[estado]||'Consulta con el taller.'}</p></div>
 {actual>=0&&<ol className="cliente-linea">{pasos.map((p,i)=><li key={p} className={i<actual?'completado':i===actual?'actual':''} aria-current={i===actual?'step':undefined}><span aria-hidden="true">{i<actual?'✓':i===actual?'●':'○'}</span><div>{etapas[p]}{i===actual&&<small>Etapa actual</small>}</div></li>)}</ol>}
 {estado==='esperando_pago'&&Number(saldo)>0&&<button type="button" className="pay-secondary" onClick={()=>document.getElementById('pagos')?.scrollIntoView({behavior:'smooth'})}>Ir al saldo pendiente</button>}
 {media?.envio?.guia&&<div className="cliente-etapa"><strong>Guía de envío</strong><p>{media.envio.transportadora||'Transportadora'} · {media.envio.guia}</p></div>}
 <div className="cliente-foto-titulo"><h2>Fotos de tu creación</h2><button type="button" onClick={()=>setRefresh(n=>n+1)}>Actualizar</button></div>
 {err?<p className="pay-small" role="status">{err}</p>:!media?<p className="pay-small">Consultando fotos…</p>:!media.fotos.length?<p className="pay-small">Aquí verás las fotos que el taller comparta durante la producción.</p>:<div className="cliente-fotos">{media.fotos.map(f=><figure key={f.id}><a href={f.url} target="_blank" rel="noopener noreferrer"><img src={f.url} alt={f.categoria==='terminada'?'Figura terminada':'Avance de tu figura'} loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true;setErr('Un enlace de foto venció. Pulsa Actualizar.')}}/></a><figcaption>{f.categoria==='terminada'?'Figura terminada':etapas[f.etapa]||'Avance'}<small>{new Date(f.creado_en).toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Bogota'})}</small></figcaption></figure>)}</div>}
 </section>
}
