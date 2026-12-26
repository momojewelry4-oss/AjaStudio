import {foto} from './documentos.mjs';
export async function imagen(file){
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
export async function recorte(f){
 const c=document.createElement('canvas');c.width=734;c.height=1050;
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
 foto(g,{...f,gris:false},c.width,c.height);
 const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.97));
 if(!blob)throw Error('No se pudo preparar la foto.');
 return blob
}
export async function cola(user,agregar=[],quitar=[]){
 if(!user)throw Error('Inicia sesión en el taller.');
 const db=await new Promise((ok,fail)=>{
  const req=indexedDB.open('aja-fotos-'+user,1);
  req.onupgradeneeded=()=>req.result.createObjectStore('fotos',{keyPath:'key'});
  req.onerror=()=>fail(req.error);req.onsuccess=()=>ok(req.result)
 });
 try{return await new Promise((ok,fail)=>{
  const tx=db.transaction('fotos','readwrite'),s=tx.objectStore('fotos');
  for(const k of quitar)s.delete(k);
  for(const v of agregar)s.put(v);
  const r=s.getAll();
  tx.oncomplete=()=>ok(r.result.sort((a,b)=>a.codigo.localeCompare(b.codigo,'es',{numeric:true})));
  tx.onabort=()=>fail(Error('No se guardó el lote. Revisa el espacio disponible y los permisos del navegador.'))
 })}finally{db.close()}
}
