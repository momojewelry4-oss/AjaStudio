import {PROYECTO_URL,CLAVE_PUBLICABLE} from '../admin/config';
export const url=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim();
export const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
export async function seguimiento(accion,datos={},jwt){
 const r=await fetch(url+'/functions/v1/aja-seguimiento',{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(jwt?{Authorization:'Bearer '+jwt}:{})},body:JSON.stringify({accion,...datos}),cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json();if(!r.ok)throw Error(d.error||'No pudimos consultar tu pedido.');return d;
}
export const etapas={por_confirmar:'Por confirmar',por_imprimir:'Por imprimir',impreso:'Impreso',pintando:'Pintando',acabados:'Últimos detalles',embalaje:'En embalaje',esperando_pago:'Esperando pago',enviada:'Enviado',entregada:'Entregado',cancelada:'Cancelado'};
