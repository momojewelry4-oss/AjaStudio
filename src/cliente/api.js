import {PROYECTO_URL,CLAVE_PUBLICABLE} from '../admin/config';
export const url=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim();
export const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
export async function seguimiento(accion,datos={},jwt){
 const lectura=['abrir_codigo','config_codigo','fotos','estilos'].includes(accion);
 const controller=lectura?new AbortController():null;
 const limite=controller?setTimeout(()=>controller.abort(),15000):null;
 try{
  const r=await fetch(url+'/functions/v1/aja-seguimiento',{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(jwt?{Authorization:'Bearer '+jwt}:{})},body:JSON.stringify({accion,...datos}),cache:'no-store',referrerPolicy:'no-referrer',...(controller?{signal:controller.signal}:{})});
  const d=await r.json();if(!r.ok)throw Error(d.error||'No pudimos consultar tu pedido.');return d;
 }catch(e){
  if(controller?.signal.aborted)throw Error('La conexión está tardando demasiado. Vuelve a intentar.');
  throw e;
 }finally{if(limite!==null)clearTimeout(limite)}
}
export const etapas={por_confirmar:'Por confirmar',por_imprimir:'Por imprimir',impreso:'Impreso',pintando:'Pintando',acabados:'Últimos detalles',embalaje:'En embalaje',esperando_pago:'Esperando pago',enviada:'Enviado',entregada:'Entregado',cancelada:'Cancelado'};
