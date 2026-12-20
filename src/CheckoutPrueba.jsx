import {useEffect,useRef,useState} from 'react';
import {checkoutPrueba,enlacePagoPrueba} from './checkoutPrueba.js';
import {dinero} from './promo';

export function PedidoWebCreado({data}){
 return <div className="pedido-estado" role="status"><h4>Pedido de prueba creado ✓</h4><p><strong>{data.referencia}</strong> · {dinero(data.cotizacion.total_cop)} · {data.plan_pago==='anticipo'?'Anticipo del 50 %':'Pago completo'}</p><p>Guarda el enlace para probar el pago y consultar el saldo más tarde.</p><a className="cotizador-agregar" href={enlacePagoPrueba()}>Abrir mi enlace de pago →</a><p className="flujo-nota">No se creó un pedido real ni se enviaron datos a Sheets.</p></div>;
}
export default function CheckoutPrueba({carrito,envio,descuento,onBack}){
 const [data,setData]=useState(null),[plan,setPlan]=useState('anticipo'),[busy,setBusy]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const locked=useRef(false);
 const datos={productos:carrito.map(p=>({tipo:p.tipo,subcategoria:p.subcategoria,medida_cm:p.medidaCm,cantidad:p.cantidad,mascota:p.conMascota,accesorios:p.llaveros.length,figura_llavero:p.figuraLlavero,base:p.base,sellado:p.sellado})),municipio:envio.codigoMunicipio,area:envio.areaEntrega,descuento};
 const params=JSON.stringify(datos);
 useEffect(()=>{
  let active=true;setBusy(true);setError('');setData(null);
  checkoutPrueba('checkout_cotizar',JSON.parse(params)).then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)});
  return()=>{active=false};
 },[params]);
 async function crear(){
  if(locked.current||!data?.cotizacion||data.creado)return;
  locked.current=true;setBusy(true);setNotice('');setError('');
  try{
   const d=await checkoutPrueba('checkout_crear',{...datos,plan,esperada:data.cotizacion});
   setData(d);
   if(!d.creado)setNotice('Cambió la tarifa vigente. Revisa el nuevo importe y confirma otra vez.');
  }catch(e){setError(e.message)}finally{locked.current=false;setBusy(false)}
 }
 if(data?.creado)return <PedidoWebCreado data={data}/>;
 const c=data?.cotizacion,importe=c?(plan==='anticipo'?Math.ceil(c.total_cop/2):c.total_cop):0,fee=Math.round(importe*.05);
 return <div className="aj-checkout-test">
  <h4>Confirma tu pedido de prueba</h4>
  <p className="flujo-nota">Verificamos los precios y el envío en Supabase. No ingreses datos personales reales. Solo se guardan las opciones de precio, el destino y el pago ficticio.</p>
  {busy&&!c&&<p role="status">Calculando el total seguro…</p>}
  {c&&<><div className="carrito-resumen">
   <div className="carrito-total-final"><span>Productos</span><strong>{dinero(c.subtotal_cop)}</strong></div>
   {c.descuento_cop>0&&<div className="carrito-total-final"><span>Descuento</span><strong>−{dinero(c.descuento_cop)}</strong></div>}
   <div className="carrito-total-final"><span>Envío · Zona {c.zona}</span><strong>{c.envio_cop?dinero(c.envio_cop):'Gratis'}</strong></div>
   <div className="carrito-total-final"><span>Total confirmado</span><strong>{dinero(c.total_cop)}</strong></div>
   <small>{c.municipio}, {c.departamento}</small>
  </div><fieldset disabled={busy} style={{border:'1px solid #e2d5cc',borderRadius:12,padding:12,margin:'12px 0',display:'grid',gap:10}}>
   <legend>¿Cuánto quieres pagar ahora?</legend>
   <label><input type="radio" name="plan-prueba" checked={plan==='anticipo'} onChange={()=>setPlan('anticipo')}/> Anticipo del 50 % · {dinero(Math.ceil(c.total_cop/2))}</label>
   <label><input type="radio" name="plan-prueba" checked={plan==='completo'} onChange={()=>setPlan('completo')}/> Pago completo · {dinero(c.total_cop)}</label>
  </fieldset>
  <div className="pedido-estado"><p><strong>Bre-B</strong> · {dinero(importe)}</p><p><strong>Mercado Pago</strong> · Pago con tarjeta · {dinero(importe+fee)} (incluye {dinero(fee)} de cargo del 5 %).</p>{plan==='anticipo'&&<small>Saldo de productos y envío: {dinero(c.total_cop-importe)}. Podrás elegir cualquiera de los dos medios después.</small>}</div>
  </>}
  {notice&&<p role="status" className="pedido-estado">{notice}</p>}
  {error&&<p role="alert" className="pedido-estado">{error}</p>}
  <button type="button" className="cotizador-agregar" onClick={crear} disabled={busy||!c}>{busy?'Procesando…':'Crear pedido de prueba y continuar →'}</button>
  <button type="button" className="llavero-agregar" disabled={busy} onClick={onBack}>Volver al carrito</button>
 </div>;
}
