import { createClient } from '@supabase/supabase-js';
import { PROYECTO_URL,CLAVE_PUBLICABLE } from './config';
export const DEMO = import.meta.env.VITE_ADMIN_DEMO === 'true';
const url=(import.meta.env.VITE_SUPABASE_URL||PROYECTO_URL).trim();
const key=(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||CLAVE_PUBLICABLE).trim();
function valida(){
  try{
    const u=new URL(url);
    if(u.protocol!=='https:' || u.pathname !== '/' || !u.hostname.endsWith('.supabase.co'))return false;
    if(key.startsWith('sb_publishable_'))return true;
    return JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';
  }catch{return false}
}
export const supabase= !DEMO && valida() ? createClient(url,key,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}}):null;
async function consultar(nombre,promise){
 const {data,error}=await promise;
 if(error)throw Error('No pudimos cargar '+nombre+': '+error.message);
 return data;
}
export async function cargarDatos(){
 const permiso=await supabase.rpc('aja_es_admin');
 if(permiso.error || permiso.data!==true)throw Error('Tu cuenta no tiene autorización para el taller.');
 // Prioriza pedidos en producción; los cancelados/entregados no desplazan encargos activos antiguos.
 const columnas='id,referencia,cliente_id,estado,plan_pago,por_cotizar,total_cop,subtotal_cop,descuento_cop,responsable,motivo_cancelacion,cancelado_en,actualizado_en,fecha_deseada,primera_fecha_posible,saldo_habilitado,creado_en,zona_envio,costo_envio_cop,cliente_snapshot,direccion_entrega,origen,notas_taller,archivado_en,eliminado_taller_en,eliminado_prueba';
 const [activos,cerrados,archivados,eliminados]=await Promise.all([
  consultar('pedidos activos',supabase.from('aja_pedidos').select(columnas).is('eliminado_taller_en',null).is('archivado_en',null).not('estado','in','(entregada,cancelada)').order('creado_en',{ascending:false}).limit(500)),
  consultar('pedidos históricos',supabase.from('aja_pedidos').select(columnas).is('eliminado_taller_en',null).is('archivado_en',null).in('estado',['entregada','cancelada']).order('creado_en',{ascending:false}).limit(80)),
  consultar('pedidos archivados',supabase.from('aja_pedidos').select(columnas).is('eliminado_taller_en',null).not('archivado_en','is',null).order('archivado_en',{ascending:false}).limit(100)),
  consultar('registro financiero de pedidos eliminados',supabase.from('aja_pedidos').select(columnas).not('eliminado_taller_en','is',null).order('eliminado_taller_en',{ascending:false}).limit(100))
 ]);
 const pedidos=[...new Map([...activos,...cerrados,...archivados,...eliminados].map(p=>[p.id,p])).values()].sort((a,b)=>String(b.creado_en).localeCompare(String(a.creado_en)));
 const ids=pedidos.map(p=>p.id);
 const operativos=pedidos.filter(p=>!p.eliminado_taller_en).map(p=>p.id);
 async function porPedidos(tabla,cols,seleccion=ids){
   const arr=[];
   for(let i=0;i<seleccion.length;i+=40)arr.push(...await consultar(tabla,supabase.from(tabla).select(cols).in('pedido_id',seleccion.slice(i,i+40)).limit(1000)));
   return arr;
 }
 const [clientes,pagos,saldos,productos,media,bloqueos,tarifas,zonas]=await Promise.all([
   consultar('clientes',supabase.from('aja_clientes').select('id,nombre,email,celular,creado_en').order('creado_en',{ascending:false}).limit(300)),
   porPedidos('aja_pagos','id,pedido_id,finalidad,proveedor,monto_cop,estado,monto_confirmado_cop,monto_reembolsado_cop,verificado_en,creado_en,medio_manual,referencia_proveedor'),
   porPedidos('aja_saldos','*'),
   porPedidos('aja_productos','*',operativos),
   porPedidos('aja_media','id,pedido_id,categoria,producto_id,etapa,creado_en,visible_cliente',operativos),
   consultar('bloqueos',supabase.from('aja_bloqueos').select('*').order('desde').limit(300)),
   consultar('tarifas',supabase.from('aja_configuraciones').select('*').eq('clave','tarifas').order('vigente_desde',{ascending:false}).limit(20)),
   consultar('zonas',supabase.from('aja_zonas_envio').select('*').order('zona'))
 ]);
 const accesorios=[];
 for(let i=0;i<productos.length;i+=40){
   accesorios.push(...await consultar('accesorios',supabase.from('aja_accesorios').select('*').in('producto_id',productos.slice(i,i+40).map(p=>p.id)).limit(1000)));
 }
 const comprobar=await supabase.rpc('aja_es_admin');
 if(comprobar.error||comprobar.data!==true)throw Error('Tu cuenta ya no tiene autorización para el taller.');
 return {pedidos,clientes,pagos,saldos,productos,accesorios,media:media.sort((a,b)=>String(a.creado_en).localeCompare(String(b.creado_en))),bloqueos,tarifas,zonas};
}
