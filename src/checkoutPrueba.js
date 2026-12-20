import {PROYECTO_URL,CLAVE_PUBLICABLE} from './admin/config';
export const CHECKOUT_PRUEBA=new URLSearchParams(location.search).get('checkout')==='prueba'&&new URLSearchParams(location.search).get('solicitud')!=='privada';
const token=new URLSearchParams(location.hash.slice(1)).get('token')||'';
const url=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim();
const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
export const enlacePagoPrueba=()=>new URL('pedido.html#token='+token,location.href).href;
export async function checkoutPrueba(accion,datos={}){
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Abre el enlace privado que generaste en Mi taller.');
 const r=await fetch(url+'/functions/v1/aja-mp-prueba',{method:'POST',headers:{'Content-Type':'application/json',apikey:key},body:JSON.stringify({accion,token,...datos}),cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json();
 if(!r.ok||d.modo!=='prueba')throw Error(d.error||'No se pudo conectar la prueba.');
 return d;
}
