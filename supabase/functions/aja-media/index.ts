// Edge Function: usar --no-verify-jwt solo porque verificamos el JWT con Auth aquí.
// Nunca compartir las variables de Cloudinary ni service_role con el frontend.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1';
import {v2 as cloudinary} from 'npm:cloudinary@2.8.0';
const allowed=new Set(['https://ajastudio.online','https://www.ajastudio.online','http://localhost:5173','http://localhost:4173']);
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':allowed.has(origin)?origin:'https://ajastudio.online','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 const out=(data:unknown,status=200)=>Response.json(data,{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||(origin&&!allowed.has(origin)))return out({error:'No autorizado'},403);
 try{
  const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!jwt)return out({error:'Inicia sesión'},401);
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:userError}=await db.auth.getUser(jwt);
  if(userError||!user)return out({error:'Sesión inválida'},401);
  const {data:admin,error:adminError}=await db.from('aja_administradores').select('user_id').eq('user_id',user.id).maybeSingle();
  if(adminError||!admin)return out({error:'Acceso denegado'},403);
  const cloud_name=Deno.env.get('AJA_CLOUDINARY_CLOUD_NAME'),api_key=Deno.env.get('AJA_CLOUDINARY_API_KEY'),api_secret=Deno.env.get('AJA_CLOUDINARY_API_SECRET');
  if(!cloud_name||!api_key||!api_secret)return out({error:'Cloudinary todavía no está configurado'},503);
  cloudinary.config({cloud_name,api_key,api_secret,secure:true});
  if(req.headers.get('content-type')?.includes('application/json')){
   const b=await req.json();if(b.accion!=='ver'||typeof b.media_id!=='string')return out({error:'Solicitud inválida'},400);
   const {data:m,error}=await db.from('aja_media').select('cloudinary_public_id,cloudinary_delivery_type').eq('id',b.media_id).maybeSingle();
   if(error||!m)return out({error:'Foto no encontrada'},404);
   return out({url:cloudinary.utils.private_download_url(m.cloudinary_public_id,'webp',{resource_type:'image',type:m.cloudinary_delivery_type,expires_at:Math.floor(Date.now()/1000)+300,attachment:false})});
  }
  const len=Number(req.headers.get('content-length')||0);if(len>750000)return out({error:'Foto demasiado grande'},413);
  const f=await req.formData();const pid=f.get('pedido'),categoria=f.get('categoria'),archivo=f.get('archivo');
  if(typeof pid!=='string'||typeof categoria!=='string'||!['referencia','avance','terminada','comprobante'].includes(categoria)||!(archivo instanceof File)||archivo.type!=='image/webp'||archivo.size<12||archivo.size>600*1024)return out({error:'Archivo inválido'},400);
  const {data:p,error:pe}=await db.from('aja_pedidos').select('id,estado').eq('id',pid).maybeSingle();if(pe||!p)return out({error:'Pedido no encontrado'},404);
  const bytes=new Uint8Array(await archivo.arrayBuffer());
  if(new TextDecoder().decode(bytes.subarray(0,4))!=='RIFF'||new TextDecoder().decode(bytes.subarray(8,12))!=='WEBP')return out({error:'El archivo no es WebP'},400);
  // Identificador sin PII; solo administradores pueden cargar y recuperar.
  const public_id='aja_privado/'+pid+'/'+crypto.randomUUID();
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const r=await cloudinary.uploader.upload('data:image/webp;base64,'+btoa(binary),{resource_type:'image',type:'authenticated',public_id,overwrite:false,format:'webp',allowed_formats:['webp']});
  if(r.type!=='authenticated'||r.format!=='webp'||r.public_id!==public_id){await cloudinary.uploader.destroy(r.public_id,{type:r.type,resource_type:'image'});return out({error:'La foto no se almacenó de forma privada'},502);}
  const {data:m,error}=await db.from('aja_media').insert({pedido_id:pid,categoria,etapa:p.estado,cloudinary_public_id:r.public_id,cloudinary_delivery_type:'authenticated',cloudinary_resource_type:'image'}).select('id').single();
  if(error||!m){await cloudinary.uploader.destroy(r.public_id,{type:'authenticated',resource_type:'image'});return out({error:'No se guardó la referencia'},500);}
  await db.from('aja_historial').insert({pedido_id:pid,autor_id:user.id,accion:'foto_adjunta',detalle:{media_id:m.id,categoria,etapa:p.estado}});
  return out({id:m.id});
 }catch{return out({error:'No se pudo procesar la fotografía'},500);}
});
