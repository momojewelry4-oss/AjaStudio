import {useState,useEffect} from 'react';
import {url,key} from './cliente/api';
import {BASE} from './volumen.mjs';
export function usarVolumen(){
 const [v,set]=useState({tasas:BASE,cargado:false});
 useEffect(()=>{
  let vivo=true;
  fetch(url+'/rest/v1/aja_descuentos_volumen?select=tasas&id=eq.true',{headers:{apikey:key},cache:'no-store'}).then(async r=>{
   if(!r.ok)throw Error();
   const t=(await r.json())[0]?.tasas;
   if(!Array.isArray(t)||t.length!==4)throw Error();
   if(vivo)set({tasas:t,cargado:true});
  }).catch(()=>{if(vivo)set({tasas:BASE,cargado:false,error:true})});
  return()=>{vivo=false};
 },[]);
 return v;
}
