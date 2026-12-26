import {useEffect,useState} from 'react';
import {url,key,seguimiento} from './cliente/api';

export function usePrevision(dias,persona='',cliente=null){
 const [estado,set]=useState({}), [intento,reintentar]=useState(0);
 const clave=dias+'-'+persona;
 useEffect(()=>{
  if(!dias)return;
  let activo=true,ocupado=false;
  const controller=new AbortController();
  async function consultar(){
   if(ocupado||document.hidden)return;
   ocupado=true;
   try{
    const args={p_dias:dias,p_persona:persona||null};
    let plan;
    if(cliente){
     const {data,error}=await cliente.rpc('aja_prevision',args);
     if(error)throw error;
     plan=data;
    }else{
     const r=await fetch(url+'/rest/v1/rpc/aja_prevision',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
     if(!r.ok)throw Error();
     plan=await r.json();
    }
    if(!plan?.lista)throw Error();
    if(activo)set({...plan,clave});
   }catch{if(activo)set({clave,error:true})}
   finally{ocupado=false}
  }
  consultar();
  const t=setInterval(consultar,60000);
  window.addEventListener('focus',consultar);
  document.addEventListener('visibilitychange',consultar);
  return ()=>{activo=false;controller.abort();clearInterval(t);window.removeEventListener('focus',consultar);document.removeEventListener('visibilitychange',consultar)};
 },[dias,persona,cliente,clave,intento]);
 return !dias?null:estado.clave===clave?{...estado,retry:()=>reintentar(x=>x+1)}:{};
}
const fecha=d=>new Date(d+'T12:00:00-05:00').toLocaleDateString('es-CO',{timeZone:'America/Bogota',weekday:'long',month:'long',day:'numeric',year:'numeric'});
export function AvisoFecha({plan,deseada,fijo=false}){
 if(!plan)return null;
 return <div role="status" style={{background:'#703743',color:'#fff8eb',padding:'20px',margin:'16px 0',borderRadius:16,gridColumn:'1 / -1',lineHeight:1.45,fontSize:15,textAlign:'left'}}>
 {plan.error?<>No pudimos consultar la agenda. La fecha sigue pendiente de confirmación. <button type="button" onClick={plan.retry} style={{color:'#703743',background:'white',borderRadius:8,padding:6}}>Reintentar</button></>:!plan.lista?'Consultando disponibilidad…':<>
 <div style={{fontWeight:700,color:'inherit'}}>Fecha más probable de preparación</div>
 <div style={{fontSize:'clamp(23px,4vw,34px)',fontWeight:800,lineHeight:1.1,margin:'8px 0 12px',color:'inherit'}}>{fecha(plan.lista)}</div>
 {plan.inicio&&<>Inicio previsto el {fecha(plan.inicio)}. </>}
 {deseada&&deseada<plan.lista&&<div style={{fontWeight:700,margin:'8px 0',color:'inherit'}}>Tu fecha del {fecha(deseada)} es anterior. Intentaremos adelantar el pedido, pero no podemos garantizarlo.</div>}
 {fijo?'':'El cupo se asigna al registrar el pedido. '}El transporte toma tiempo adicional.
 </>}
 </div>
}
export function AgendaPedido({token,revision}){
 const [plan,set]=useState({}),[intento,retry]=useState(0);
 useEffect(()=>{
  if(!token)return;
  let activo=true;
  const cargar=()=>seguimiento('agenda_pedido',{token}).then(p=>{if(activo)set(p.lista?p:null)}).catch(()=>{if(activo)set({error:true,retry:()=>retry(n=>n+1)})});
  cargar();window.addEventListener('focus',cargar);
  return ()=>{activo=false;window.removeEventListener('focus',cargar)};
 },[token,intento,revision]);
 return token?<AvisoFecha plan={plan} deseada={plan?.deseada} fijo/>:null;
}
