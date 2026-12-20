// Recepción de pedidos por invitación privada. No cobra ni crea pagos.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1';
import {v2 as cloudinary} from 'npm:cloudinary@2.8.0';
const origins=new Set(['https://ajastudio.online','https://www.ajastudio.online','http://localhost:5173','http://localhost:4173']);
const hex=(b:Uint8Array)=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
const hash=async(t:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function cloud(){
 const cloud_name=Deno.env.get('AJA_CLOUDINARY_CLOUD_NAME'),api_key=Deno.env.get('AJA_CLOUDINARY_API_KEY'),api_secret=Deno.env.get('AJA_CLOUDINARY_API_SECRET');
 if(!cloud_name||!api_key||!api_secret)throw Error('Cloudinary no configurado');
 cloudinary.config({cloud_name,api_key,api_secret,secure:true});
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':origins.has(origin)?origin:'https://ajastudio.online','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
 const out=(d:any,status=200)=>Response.json(d,{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||(origin&&!origins.has(origin)))return out({error:'No autorizado.'},403);
 try{
  const form=req.headers.get('content-type')?.startsWith('multipart/form-data'),max=form?650000:110000;
  if(Number(req.headers.get('content-length')||0)>max)return out({error:'Archivo o datos demasiado grandes.'},413);
  const reader=req.body?.getReader();if(!reader)return out({error:'Solicitud inválida.'},400);
  const chunks:Uint8Array[]=[];let len=0;
  while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>max){await reader.cancel();return out({error:'Solicitud demasiado grande.'},413)}chunks.push(value)}
  const bytes=new Uint8Array(len);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  let b:any,archivo:FormDataEntryValue|null=null;
  try{if(form){const f=await new Response(bytes,{headers:{'Content-Type':req.headers.get('content-type')!}}).formData();b={accion:'subir',token:f.get('token'),pos:Number(f.get('pos')),num:Number(f.get('num'))};archivo=f.get('archivo')}else b=JSON.parse(new TextDecoder().decode(bytes))}catch{return out({error:'Solicitud inválida.'},400)}
  if(!b||typeof b!=='object')return out({error:'Solicitud inválida.'},400);
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  if(b.accion==='calendario'){
   // Solo se publican fechas; nunca motivo, clientes ni identificadores internos.
   const hoy=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const inicio=Date.parse(hoy+'T00:00:00Z'),fin=Math.max(inicio+366*86400000,Date.parse('2027-12-31T00:00:00Z'));
   const {data:r,error:e}=await db.from('aja_bloqueos').select('desde,hasta').gte('hasta',hoy).lte('desde',new Date(fin).toISOString().slice(0,10)).limit(1000);
   if(e)return out({error:'Calendario temporalmente no disponible'},503);
   const fechas=new Set<string>();
   for(const x of r||[]){const a=Math.max(inicio,Date.parse(x.desde+'T00:00:00Z')),b=Math.min(fin,Date.parse(x.hasta+'T00:00:00Z'));for(let t=a;t<=b;t+=86400000)fechas.add(new Date(t).toISOString().slice(0,10))}
   return out({bloqueados:[...fechas].sort()});
  }
  if(['publica_config','publica_invitar'].includes(b.accion)){
   const sitekey=Deno.env.get('AJA_TURNSTILE_SITE_KEY')?.trim()||'', secret=Deno.env.get('AJA_TURNSTILE_SECRET')?.trim()||'';
   const {data:cfg,error:ce}=await db.from('aja_portal_config').select('solicitudes_publicas,info_comercial').eq('id',true).single();
   const activa=!ce&&cfg?.solicitudes_publicas===true&&!!sitekey&&!!secret;
   if(b.accion==='publica_config')return out({activa,sitekey:activa?sitekey:null,info_comercial:cfg?.info_comercial||null});
   if(!activa)return out({error:'Solicitudes en línea pausadas. Contacta con el taller.'},409);
   if(!['https://ajastudio.online','https://www.ajastudio.online'].includes(origin)||typeof b.respuesta!=='string'||b.respuesta.length<1||b.respuesta.length>2048)return out({error:'Completa la verificación de seguridad desde ajastudio.online.'},400);
   const rr=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret,response:b.respuesta}),signal:AbortSignal.timeout(10000)});
   if(!rr.ok)return out({error:'No se pudo verificar la solicitud.'},503);
   const verified=await rr.json();
   if(verified.success!==true||verified.action!=='aja_solicitud'||!['ajastudio.online','www.ajastudio.online'].includes(verified.hostname)||('https://'+verified.hostname)!==origin)return out({error:'Verificación vencida o inválida. Intenta de nuevo.'},403);
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));
   const {error:e}=await db.rpc('aja_solicitud_publica_invitar',{p_hash:await hash(token)});
   if(e)return out({error:'Se alcanzó el límite diario o las solicitudes están pausadas. Escríbenos por WhatsApp.'},429);
   return out({token});
  }
  if(['invitar','ver_foto','descartar'].includes(b.accion)){
   const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!jwt)return out({error:'Inicia sesión.'},401);
   const {data:{user},error:ue}=await db.auth.getUser(jwt);if(ue||!user)return out({error:'Sesión inválida.'},401);
   const {data:admin,error:ae}=await db.from('aja_administradores').select('user_id').eq('user_id',user.id).maybeSingle();if(ae||!admin)return out({error:'Acceso denegado.'},403);
   if(b.accion==='invitar'){
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    const {error}=await db.from('aja_solicitudes_web').insert({creado_por:user.id,token_hash:await hash(token)});
    return error?out({error:'No se pudo crear la invitación. Comprueba el SQL.'},500):out({token});
   }
   if(!uuid.test(b.id||''))return out({error:'Identificador inválido.'},400);
   if(b.accion==='ver_foto'){
    const {data:f,error}=await db.from('aja_solicitudes_web_fotos').select('cloudinary_public_id,estado,solicitud_id').eq('id',b.id).maybeSingle();
    if(error||f?.estado!=='lista')return out({error:'Foto no disponible.'},404);
    const {data:s}=await db.from('aja_solicitudes_web').select('estado').eq('id',f.solicitud_id).maybeSingle();
    if(!s||!['cargando','recibida','registrada'].includes(s.estado))return out({error:'Foto no disponible.'},404);
    cloud();return out({url:cloudinary.utils.private_download_url(f.cloudinary_public_id,'webp',{resource_type:'image',type:'authenticated',expires_at:Math.floor(Date.now()/1000)+300,attachment:false})});
   }
   if(b.confirmar!==true)return out({error:'Confirma que deseas descartar la solicitud.'},400);
   const {data:ids,error}=await db.rpc('aja_solicitud_web_descartar',{p_id:b.id,p_final:false});
   if(error)return out({error:'No se puede descartar ahora. Confirma que no haya fotos subiendo ni pedido registrado.'},409);
   if(ids.length)cloud();
   for(const public_id of ids){
    const r=await cloudinary.uploader.destroy(public_id,{resource_type:'image',type:'authenticated',invalidate:true});
    if(!['ok','not found'].includes(r.result))throw Error('No se completó la limpieza de fotos');
   }
   const {error:finish}=await db.rpc('aja_solicitud_web_descartar',{p_id:b.id,p_final:true});
   if(finish)throw Error('No se completó el descarte');
   return out({ok:true});
  }
  if(!['estado','cotizar','iniciar','subir','finalizar'].includes(b.accion)||typeof b.token!=='string'||!/^[0-9a-f]{64}$/.test(b.token))return out({error:'Invitación inválida.'},401);
  const h=await hash(b.token);
  const {data:s,error:se}=await db.from('aja_solicitudes_web').select('id,referencia,estado,expira_en,cotizacion').eq('token_hash',h).gt('expira_en',new Date().toISOString()).maybeSingle();
  if(se||!s||['descartando','descartada'].includes(s.estado))return out({error:'Invitación vencida o no disponible.'},401);
  if(b.accion==='estado'){
   const {data:f,error}=await db.from('aja_solicitudes_web_fotos').select('posicion,numero,estado').eq('solicitud_id',s.id).order('posicion').order('numero');
   if(error)throw Error('No se pudo recuperar la solicitud');
   return out({referencia:s.referencia,estado:s.estado,fotos:f,productos:s.estado==='cargando'?s.cotizacion?.productos?.map((p:any)=>({tipo:p.tipo,subcategoria:p.subcategoria,medida_cm:p.medida_cm})):null});
  }
  if(b.accion==='finalizar'){
   const {data,error}=await db.rpc('aja_solicitud_web_finalizar',{p_hash:h});
   return error?out({error:'Faltan fotografías o la invitación venció.'},409):out({referencia:data,estado:'recibida'});
  }
  if(b.accion==='subir'){
   if(!(archivo instanceof File)||archivo.type!=='image/webp'||archivo.size<12||archivo.size>600*1024||!Number.isInteger(b.pos)||!Number.isInteger(b.num))return out({error:'Foto WebP inválida.'},400);
   const image=new Uint8Array(await archivo.arrayBuffer());const dec=new TextDecoder();
   if(dec.decode(image.subarray(0,4))!=='RIFF'||dec.decode(image.subarray(8,12))!=='WEBP')return out({error:'El archivo no es WebP.'},400);
   cloud();const reserva=crypto.randomUUID();
   const {data:f,error}=await db.rpc('aja_solicitud_web_reservar',{p_hash:h,p_pos:b.pos,p_num:b.num,p_reserva:reserva});
   if(error)return out({error:'La foto no está disponible para cargar. Si está en curso, espera unos minutos.'},409);
   if(f.lista)return out({ok:true});
   let binary='';for(let i=0;i<image.length;i+=8192)binary+=String.fromCharCode(...image.subarray(i,i+8192));
   try{
    const r=await cloudinary.uploader.upload('data:image/webp;base64,'+btoa(binary),{resource_type:'image',type:'authenticated',public_id:f.public_id,overwrite:false,format:'webp',allowed_formats:['webp'],timeout:30000});
    if(r.public_id!==f.public_id||r.type!=='authenticated'||r.format!=='webp')throw Error('No se verificó el almacenamiento privado');
    const {data:ok,error:fe}=await db.rpc('aja_solicitud_web_foto_resultado',{p_id:f.id,p_reserva:reserva,p_ok:true});
    if(fe||ok!==true)throw Error('No se confirmó la fotografía');return out({ok:true});
   }catch{
    // Mantener un identificador fijo para reintentos sin duplicar archivos.
    await db.rpc('aja_solicitud_web_foto_resultado',{p_id:f.id,p_reserva:reserva,p_ok:false});
    return out({error:'No se guardó la foto privada. Puedes reintentar.'},502);
   }
  }
  if(!Array.isArray(b.opciones)||b.opciones.length<1||b.opciones.length>8||typeof b.municipio!=='string'||!/^\d{5}$/.test(b.municipio)||!['urbana','rural'].includes(b.area)||typeof b.codigo!=='string'||b.codigo.length>100)return out({error:'Revisa carrito y destino.'},400);
  const args={p_municipio:b.municipio,p_area:b.area,p_codigo:b.codigo};
  if(b.accion==='cotizar'){
   if(s.estado!=='invitada')return out({error:'La invitación ya se utilizó.'},409);
   const {data,error}=await db.rpc('aja_checkout_cotizar_prueba',{p_productos:b.opciones,p_codigo_municipio:b.municipio,p_area:b.area,p_descuento:b.codigo});
   return error?out({error:'Revisa las figuras, descuento y destino.'},400):out({cotizacion:data});
  }
  const {data,error}=await db.rpc('aja_solicitud_web_iniciar',{p_hash:h,p_opciones:b.opciones,...args,p_plan:b.plan,p_esperada:b.esperada,p_datos:b.datos});
  return error?out({error:'Revisa contacto, documento de quien recibe, fecha, accesorios y fotos; una invitación solo admite una solicitud.'},400):out(data);
 }catch{console.warn('aja-solicitud-web: operación no completada');return out({error:'No se pudo completar la solicitud. Intenta de nuevo o contacta al taller.'},502)}
});
