// Desplegar con Verify JWT with legacy secret OFF: cada acción verifica su propio acceso.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1';
import {v2 as cloudinary} from 'npm:cloudinary@2.8.0';
const origins=new Set(['https://ajastudio.online','https://www.ajastudio.online','http://localhost:5173','http://localhost:4173']);
const hex=(a:Uint8Array)=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');
const hash=async(s:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':origins.has(origin)?origin:'https://ajastudio.online','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 const out=(data:unknown,status=200)=>Response.json(data,{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||(origin&&!origins.has(origin)))return out({error:'No autorizado'},403);
 try{
  const b=await req.json();
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  const idValido=(id:unknown)=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id);
  const tokenValido=(t:unknown)=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
  const admin=async()=>{
   const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
   if(!jwt)return null;
   const {data:{user},error}=await db.auth.getUser(jwt);
   if(error||!user)return null;
   const {data:a,error:e}=await db.from('aja_administradores').select('user_id').eq('user_id',user.id).maybeSingle();
   return !e&&a?user.id:null;
  };
  const checked=async(result:any)=>{if(result.error)throw result.error;return result.data};
  const sitekey=Deno.env.get('AJA_TURNSTILE_SITE_KEY')?.trim()||'',secret=Deno.env.get('AJA_TURNSTILE_SECRET')?.trim()||'';
  if(b.accion==='config_codigo')return out({sitekey:secret&&sitekey?sitekey:null});
  if(b.accion==='abrir_codigo'){
   const code=typeof b.codigo==='string'?b.codigo.toUpperCase().replace(/[\s-]/g,''):'';
   if(!['https://ajastudio.online','https://www.ajastudio.online'].includes(origin))return out({error:'Consulta el pedido desde ajastudio.online.'},403);
   if(!/^[0-9A-HJKMNP-TV-Z]{20}$/.test(code))return out({error:'Comprueba el código privado de 20 caracteres.'},400);
   // El código es aleatorio, de 100 bits y sólo se almacena como hash.
   // Autenticación independiente de Turnstile para consultar un pedido existente.
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));
   const status=await checked(await db.rpc('aja_codigo_abrir_limitado',{p_codigo_hash:await hash(code),p_token_hash:await hash(token)}));
   if(status==='limite')return out({error:'Hay muchas consultas en este momento. Espera un minuto y vuelve a intentar.'},429);
   return status==='ok'?out({token}):out({error:'Código no válido, vencido o temporalmente bloqueado. Escríbenos si necesitas ayuda.'},404);
  }
  if(['emitir_codigo','codigo_admin','revocar_codigos','limpiar_media','estado_limpieza'].includes(b.accion)){
   const esAdmin=b.accion!=='emitir_codigo',uid=esAdmin?await admin():null;
   if(esAdmin&&!uid)return out({error:'Acceso denegado'},403);
   if(b.accion==='estado_limpieza'){
    const r=await db.from('aja_limpieza_media').select('id',{count:'exact',head:true});if(r.error)throw r.error;
    return out({pendientes:r.count||0});
   }
   if(b.accion==='limpiar_media'){
    const cloud_name=Deno.env.get('AJA_CLOUDINARY_CLOUD_NAME'),api_key=Deno.env.get('AJA_CLOUDINARY_API_KEY'),api_secret=Deno.env.get('AJA_CLOUDINARY_API_SECRET');
    if(!cloud_name||!api_key||!api_secret)return out({error:'Falta la configuración de Cloudinary; la cola se conserva.'},503);
    cloudinary.config({cloud_name,api_key,api_secret,secure:true});
    const rows=await checked(await db.from('aja_limpieza_media').select('id,public_id,delivery_type').order('creado_en').limit(20));
    let eliminadas=0;
    for(const m of rows||[]){
     try{
      const r=await cloudinary.uploader.destroy(m.public_id,{type:m.delivery_type,resource_type:'image',invalidate:true});
      if(!['ok','not found'].includes(r.result))continue;
      await checked(await db.from('aja_limpieza_media').delete().eq('id',m.id));eliminadas++;
     }catch{/* cada fallo queda disponible para reintento */}
    }
    const r=await db.from('aja_limpieza_media').select('id',{count:'exact',head:true});if(r.error)throw r.error;
    return out({eliminadas,pendientes:r.count||0});
   }
   if(esAdmin&&!idValido(b.pedido_id))return out({error:'Pedido inválido'},400);
   if(b.accion==='revocar_codigos'){
    await checked(await db.rpc('aja_codigo_revocar',{p_pedido:b.pedido_id,p_admin:uid}));return out({ok:true});
   }
   if(!esAdmin&&!tokenValido(b.token))return out({error:'Enlace inválido'},401);
   const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
   const code=Array.from(crypto.getRandomValues(new Uint8Array(20)),x=>alphabet[x&31]).join('');
   const status=await checked(await db.rpc('aja_codigo_emitir',{p_pedido:esAdmin?b.pedido_id:null,p_acceso_hash:esAdmin?null:await hash(b.token),p_codigo_hash:await hash(code),p_admin:uid,p_solo_primero:!esAdmin&&b.solo_primero===true}));
   if(status==='creado')return out({codigo:code.match(/.{5}/g)!.join('-')});
   if(status==='existe')return out({existe:true});
   if(status==='limite')return out({error:'Ya existen cinco códigos activos. Solicita al taller que los renueve.'},429);
   if(status==='espera')return out({error:'Espera un minuto para emitir otro código.'},429);
   return out({error:'Acceso no disponible'},404);
  }
  // Avisos para Apps Script usando el secreto ya configurado para Sheets.
  if(['avisos_lote','avisos_confirmar','sergio_lote','sergio_confirmar'].includes(b.accion)){
   const key=Deno.env.get('AJA_SHEETS_SYNC_SECRET')||'';
   const x=await hash(req.headers.get('x-aja-sync-secret')||''),y=await hash(key);
   let diff=0;for(let i=0;i<x.length;i++)diff|=x.charCodeAt(i)^y.charCodeAt(i);
   if(key.length<32||diff)return out({error:'No autorizado'},401);
   if(b.accion==='sergio_lote'){
    const avisos=await checked(await db.rpc('aja_avisos_sergio_lote'));
    return out({avisos});
   }
   if(b.accion==='sergio_confirmar'){
    if(!Array.isArray(b.ids)||b.ids.length>10||!b.ids.length||!b.ids.every(idValido))return out({error:'Solicitud inválida'},400);
    await checked(await db.from('aja_avisos_sergio').delete().in('id',b.ids));
    return out({ok:true});
   }
   if(b.accion==='avisos_lote'){
    // Evita conservar avisos enviados indefinidamente.
    await checked(await db.from('aja_avisos_taller').delete().lt('enviado_en',new Date(Date.now()-30*86400000).toISOString()));
    const avisos=await checked(await db.from('aja_avisos_taller').select('id,tipo,referencia,creado_en').is('enviado_en',null).order('creado_en').limit(20));
    return out({avisos});
   }
   if(!Array.isArray(b.ids)||b.ids.length>20||!b.ids.length||!b.ids.every(idValido))return out({error:'Solicitud inválida'},400);
   await checked(await db.from('aja_avisos_taller').update({enviado_en:new Date().toISOString()}).in('id',b.ids).is('enviado_en',null));
   return out({ok:true});
  }
  // La elección usa el acceso privado del pedido y el pago confirmado en la base.
  if(['estilos','elegir_estilo'].includes(b.accion)){
   if(!tokenValido(b.token))return out({error:'Abre un enlace válido de tu pedido'},401);
   const save=b.accion==='elegir_estilo';
   if(save&&(!idValido(b.producto_id)||!['cumbia','lulo','cocoa'].includes(b.estilo)))return out({error:'Selecciona un estilo válido.'},400);
   const result=await checked(await db.rpc('aja_estilos_pedido',{p_acceso_hash:await hash(b.token),p_producto:save?b.producto_id:null,p_estilo:save?b.estilo:null}));
   if(result.estado==='sin_acceso')return out({error:'Abre un enlace válido de tu pedido'},401);
   if(save&&result.estado!=='disponible')return out({error:result.estado==='bloqueado'?'La fabricación ya avanzó. Comunícate con el taller.':result.estado==='pendiente_pago'?'Primero debemos confirmar el pago inicial.':'No se pudo elegir el estilo para esta referencia.'},409);
   return out(result);
  }
  if(b.accion!=='fotos'||typeof b.token!=='string'||!/^[a-f0-9]{64}$/.test(b.token))return out({error:'Acceso inválido'},401);
  const {data:a,error:ae}=await db.from('aja_accesos_pedido').select('pedido_id').eq('token_hash',await hash(b.token)).is('revocado_en',null).gt('expira_en',new Date().toISOString()).maybeSingle();
  if(ae)throw ae;if(!a)return out({error:'Abre un enlace válido de tu pedido'},401);
  const {data:p,error:pe}=await db.from('aja_pedidos').select('estado,transportadora,guia').eq('id',a.pedido_id).single();
  if(pe)throw pe;
  const {data:media,error:me}=await db.from('aja_media').select('id,categoria,etapa,creado_en,cloudinary_public_id,cloudinary_delivery_type').eq('pedido_id',a.pedido_id).eq('visible_cliente',true).in('categoria',['avance','terminada']).order('creado_en',{ascending:false}).limit(60);
  if(me)throw me;
  const cloud_name=Deno.env.get('AJA_CLOUDINARY_CLOUD_NAME'),api_key=Deno.env.get('AJA_CLOUDINARY_API_KEY'),api_secret=Deno.env.get('AJA_CLOUDINARY_API_SECRET');
  if(media?.length&&(!cloud_name||!api_key||!api_secret))return out({error:'Las fotos aún no están disponibles'},503);
  cloudinary.config({cloud_name,api_key,api_secret,secure:true});
  return out({envio:['enviada','entregada'].includes(p.estado)?{transportadora:p.transportadora,guia:p.guia}:null,
   fotos:(media||[]).map(m=>({id:m.id,categoria:m.categoria,etapa:m.etapa,creado_en:m.creado_en,url:cloudinary.utils.private_download_url(m.cloudinary_public_id,'webp',{resource_type:'image',type:m.cloudinary_delivery_type,expires_at:Math.floor(Date.now()/1000)+300,attachment:false})}))});
 }catch{ return out({error:'No pudimos consultar ahora. Intenta nuevamente más tarde.'},502); }
});
