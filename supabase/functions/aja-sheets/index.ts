// Acceso exclusivo del Apps Script. Secreto personalizado, nunca la llave service_role.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1';
const safeEqual=async(a:string,b:string)=>{
 const enc=new TextEncoder();const x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a))),y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;
};
const config:Record<string,{tabla:string,columnas:string}>={
 pedido:{tabla:'aja_pedidos',columnas:'id,referencia,origen,estado,plan_pago,subtotal_cop,descuento_cop,costo_envio_cop,total_cop,cliente_snapshot,direccion_entrega,fecha_deseada,notas_taller,creado_en,actualizado_en'},
 cliente:{tabla:'aja_clientes',columnas:'id,nombre,email,celular,creado_en,actualizado_en'},
 pago:{tabla:'aja_pagos',columnas:'id,pedido_id,finalidad,proveedor,medio_manual,monto_cop,estado,monto_confirmado_cop,monto_reembolsado_cop,referencia_proveedor,verificado_en,creado_en'},
 historial:{tabla:'aja_historial',columnas:'id,pedido_id,accion,detalle,creado_en'},
 bloqueo:{tabla:'aja_bloqueos',columnas:'id,desde,hasta,motivo'}
};
Deno.serve(async req=>{
 const out=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
 if(req.method!=='POST')return out({error:'Método inválido'},405);
 const key=Deno.env.get('AJA_SHEETS_SYNC_SECRET')||'';
 if(key.length<32||!await safeEqual(req.headers.get('x-aja-sync-secret')||'',key))return out({error:'No autorizado'},401);
 try{
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
  const b=await req.json();
  if(b.accion==='lote'){
   const {data:q,error}=await db.from('aja_sync_sheets').select('id,entidad,entidad_id,actualizado_en').in('estado',['pendiente','error']).order('actualizado_en').limit(30);
   if(error)throw error;
   const lote=[];
   for(const item of q||[]){
    const c=config[item.entidad];if(!c)continue;
    const {data:r,error}=await db.from(c.tabla).select(c.columnas).eq('id',item.entidad_id).maybeSingle();
    if(error)throw error;
    const row:Record<string,unknown>=r?{...r}:{id:item.entidad_id,eliminado:true};
    if(r&&item.entidad==='pedido'){
      const [p,s,m]=await Promise.all([db.from('aja_productos').select('id,posicion,linea,estilo,medida_cm,cantidad,precio_figura_cop,precio_mascotica_cop,base,sellado,figura_llavero,herraje_figura,forma_figura,descripcion,es_regalo,regalo_para,regalo_mensaje,detalles,aja_accesorios(nombre,cordon,cinta,letras,herraje,forma,cantidad,precio_unitario_cop)').eq('pedido_id',item.entidad_id).order('posicion'),db.from('aja_saldos').select('pagado_cop,saldo_cop').eq('pedido_id',item.entidad_id).maybeSingle(),db.from('aja_media').select('id,producto_id,categoria,cloudinary_public_id,cloudinary_delivery_type').eq('pedido_id',item.entidad_id).eq('categoria','referencia')]);
      if(p.error||s.error||m.error)throw Error('No se pudo consultar el pedido');row.productos=(p.data||[]).map(pr=>({...pr,referencias_privadas:(m.data||[]).filter(f=>f.producto_id===pr.id).map(f=>({id:f.id,cloudinary_public_id:f.cloudinary_public_id,tipo:f.cloudinary_delivery_type}))}));row.pagado_cop=s.data?.pagado_cop;row.saldo_cop=s.data?.saldo_cop;
    }
    lote.push({...item,registro:row});
   }
   return out({lote});
  }
  if(b.accion==='confirmar'&&Array.isArray(b.confirmados)&&b.confirmados.length<=30){
   let n=0;
   for(const item of b.confirmados){
    if(typeof item.id!=='string'||typeof item.actualizado_en!=='string')continue;
    // Compare-and-set: no perder cambios hechos durante la exportación.
    const {data,error}=await db.from('aja_sync_sheets').update({estado:'sincronizado',error_resumido:null}).eq('id',item.id).eq('actualizado_en',item.actualizado_en).in('estado',['pendiente','error']).select('id');
    if(error)throw error;n+=data?.length||0;
   }
   return out({confirmados:n});
  }
  return out({error:'Solicitud inválida'},400);
 }catch{return out({error:'No se pudo sincronizar. Los datos siguen en Supabase.'},500);}
});
