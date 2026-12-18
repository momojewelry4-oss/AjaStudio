// Solo se guarda el carrito cuando el cliente lo pide; nunca documento,
// dirección, teléfono, correo ni comprobante. Las fotos no salen del dispositivo.
const MARCA = 'aja-carrito-v2';
const DEMO = import.meta.env.VITE_DEMO === 'true';
export function tieneCarritoGuardado() {
  if (DEMO) return false;
  try { return localStorage.getItem(MARCA)==='si'; } catch { return false; }
}
function abrirDB() {
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(new Error('Almacenamiento no disponible'));return;}
    const req=indexedDB.open('aja-carrito-v2',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('carrito');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function operar(modo,fn) {
  const db=await abrirDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('carrito',modo);
    const req=fn(tx.objectStore('carrito'));
    tx.oncomplete=()=>{db.close();resolve(req.result)};
    tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||new Error('No se pudo guardar'))};
  });
}
export async function leerCarrito(firma) {
  if(!tieneCarritoGuardado())return [];
  const r=await operar('readonly',s=>s.get('actual'));
  if(!r || r.firma!==firma || r.vence<Date.now() || !Array.isArray(r.productos)){
    await borrarCarrito();return [];
  }
  return r.productos;
}
let cola = Promise.resolve();
function serializar(fn) {
  const tarea = cola.then(fn);
  cola = tarea.catch(() => {});
  return tarea;
}
export function guardarCarrito(productos,firma) {
  return serializar(async () => {
  if(DEMO)return;
  await operar('readwrite',s=>s.put({productos,firma,vence:Date.now()+7*86400000},'actual'));
  localStorage.setItem(MARCA,'si');
  });
}
export function borrarCarrito(){
  return serializar(async () => {
  if(DEMO)return;
  try { localStorage.removeItem(MARCA); } catch { /* almacenamiento no disponible */ }
  await operar('readwrite',s=>s.delete('actual'));
  });
}
