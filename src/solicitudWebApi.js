import {PROYECTO_URL,CLAVE_PUBLICABLE} from './admin/config';
export const SOLICITUD_WEB=new URLSearchParams(location.search).get('solicitud')==='privada';
const getToken=()=>new URLSearchParams(location.hash.slice(1)).get('token')||'';
const url=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim();
const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
export async function solicitudWeb(accion,datos={},archivo){
 const token=getToken();
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Necesitas una invitación privada válida.');
 let body,headers={apikey:key};
 if(archivo){body=new FormData();body.append('token',token);body.append('pos',String(datos.pos));body.append('num',String(datos.num));body.append('archivo',archivo,'referencia.webp')}
 else {body=JSON.stringify({accion,token,...datos});headers['Content-Type']='application/json'}
 const r=await fetch(url+'/functions/v1/aja-solicitud-web',{method:'POST',headers,body,cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json();if(!r.ok)throw Error(d.error||'No se pudo conectar con el taller.');return d;
}

export async function solicitudPublica(accion,datos={}){
 const r=await fetch(url+'/functions/v1/aja-solicitud-web',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({accion,...datos}),cache:'no-store',referrerPolicy:'no-referrer'});
 const d=await r.json();if(!r.ok)throw Error(d.error||'No se pudo iniciar la solicitud.');return d;
}
