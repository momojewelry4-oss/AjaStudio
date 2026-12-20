const limite=600*1024;
export async function comprimirWebp(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Elige una foto JPG, PNG o WebP.');
 if(file.size>20*1024*1024)throw Error('La foto supera el límite de 20 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  const escala=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*escala));c.height=Math.max(1,Math.round(bitmap.height*escala));
  c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
  const encode=q=>new Promise((resolve,reject)=>c.toBlob(b=>b?.type==='image/webp'?resolve(b):reject(Error('Tu navegador no puede convertir a WebP. Usa Chrome actualizado.')),'image/webp',q));
  let blob=await encode(.86);for(const q of [.8,.73,.66]){if(blob.size<=limite)break;blob=await encode(q);}
  if(blob.size>limite)throw Error('La imagen sigue siendo demasiado pesada; reduce sus dimensiones y prueba otra vez.');
  return blob;
 }finally{bitmap.close()}
}
