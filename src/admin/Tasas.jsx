import {useState} from 'react';
import {usarVolumen} from '../usarVolumen';
import {supabase} from './cliente';
export default function Tasas(){
 const v=usarVolumen(),[valores,set]=useState(null),[guardado,actual]=useState(null),[msg,estado]=useState(''),[busy,esperar]=useState(false);
 const antes=guardado||v.tasas,lista=valores||antes;
 async function guardar(){
  const t=lista.map(Number);
  if(lista.some((x,i)=>x===''||!Number.isInteger(t[i])||t[i]<0||t[i]>100||(i&&t[i]<t[i-1])))return estado('Usa porcentajes enteros de 0 a 100 en orden creciente.');
  if(!confirm('Se actualizarán los descuentos públicos para las próximas cotizaciones. ¿Guardar '+t.join(' %, ')+' %?'))return;
  esperar(true);
  try{const {data,error}=await supabase.rpc('aja_cambiar_volumen',{p_antes:antes,p_tasas:t});
   if(error||!data)throw Error();
   actual(t);set(null);estado('Porcentajes actualizados.');}
  catch{estado('No se guardó el cambio. Recarga para comprobar la configuración vigente.')}
  finally{esperar(false)}
 }
 return <section className="t-panel"><h3>Descuento por piezas independientes</h3>
 <p>Cuenta cada pareja o composición unida como una pieza. El descuento se aplica al valor de las figuras. No incluye envío, accesorios ni peluditos adicionales unidos. Se conserva el mayor beneficio entre código y cantidad.</p>
 {v.cargado?<><div className="t-manual-grid">{lista.map((x,i)=><label key={i}>{i+2}{i===3?' o más':''} piezas (%)<input type="number" min="0" max="100" disabled={busy} value={x} onChange={e=>{set(lista.map((y,j)=>j===i?e.target.value:y));estado('')}}/></label>)}</div>
 <button type="button" className="t-primary" disabled={busy||!valores} onClick={guardar}>Guardar porcentajes</button></>:<p>{v.error?'No se pudo leer la configuración. Comprueba la instalación de Supabase.':'Consultando porcentajes…'}</p>}<p role="status">{msg}</p></section>
}
