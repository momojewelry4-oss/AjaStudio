// PRUEBAS de transferencias directas a Bancolombia. No procesa dinero real.
// La llave guardada en la configuración de administrador NO se devuelve al cliente.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1';
import {v2 as cloudinary} from 'npm:cloudinary@2.8.0';
const allowed=new Set(['https://ajastudio.online','https://www.ajastudio.online','http://localhost:5173','http://localhost:4173']);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const hex=(b:Uint8Array)=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const hash=async(token:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
const fields='id,finalidad,monto_cop,estado,creado_en,revisado_en';
const allowedPhase=['anticipo','saldo','completo'];
function initCloud(){
 const cloud_name=Deno.env.get('AJA_CLOUDINARY_CLOUD_NAME'),api_key=Deno.env.get('AJA_CLOUDINARY_API_KEY'),api_secret=Deno.env.get('AJA_CLOUDINARY_API_SECRET');
 if(!cloud_name||!api_key||!api_secret)throw Error('Cloudinary no está configurado.');
 cloudinary.config({cloud_name,api_key,api_secret,secure:true});
}
function validText(v:unknown,min:number,max:number){return typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!/[\u0000-\u001F\u007F]/.test(v);}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':allowed.has(origin)?origin:'https://ajastudio.online','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 const out=(data:unknown,status=200)=>Response.json(data,{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||(origin&&!allowed.has(origin)))return out({error:'No autorizado'},403);
 try{
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  const isForm=req.headers.get('content-type')?.startsWith('multipart/form-data');
  const limit=isForm?720000:4096;
  if(Number(req.headers.get('content-length')||0)>limit)return out({error:'Solicitud demasiado grande'},413);
  // Limitar el cuerpo también cuando no hay Content-Length.
  const reader=req.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
  if(!reader)return out({error:'Solicitud inválida'},400);
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();return out({error:'Solicitud demasiado grande'},413);}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  let b:any,archivo:FormDataEntryValue|null=null;
  try{
   if(isForm){const form=await new Response(bytes,{headers:{'Content-Type':req.headers.get('content-type')!}}).formData();
    b={accion:'subir',token:form.get('token'),finalidad:form.get('finalidad'),monto:Number(form.get('monto'))};archivo=form.get('archivo');
   }else b=JSON.parse(new TextDecoder().decode(bytes));
  }catch{return out({error:'Solicitud inválida'},400);}
  if(!b||typeof b!=='object')return out({error:'Solicitud inválida'},400);
  async function summary(s:any,admin=false){
   const {data:rows,error}=await db.from('aja_breb_comprobantes_prueba').select(fields).eq('sesion_id',s.id).order('creado_en');
   if(error)throw Error('No se pudieron consultar los comprobantes.');
   const items=rows||[],pagado=items.filter(i=>i.estado==='aprobado').reduce((n,i)=>n+Number(i.monto_cop),0),saldo=Number(s.total_cop)-pagado;
   const quote=saldo>0&&!items.some(i=>i.estado!=='aprobado')?{finalidad:s.plan_pago==='completo'?'completo':items.length?'saldo':'anticipo',monto_cop:s.plan_pago==='anticipo'&&!items.length?Math.ceil(Number(s.total_cop)/2):saldo}:null;
   return {modo:'prueba',referencia:s.referencia,total_cop:s.total_cop,plan_pago:s.plan_pago,pagado_cop:pagado,saldo_cop:saldo,cotizacion:quote,comprobantes:items.map(i=>admin?i:{finalidad:i.finalidad,monto_cop:i.monto_cop,estado:i.estado}),expira_en:s.expira_en};
  }
  if(['configurar','config','crear_enlace','estado_admin','ver_comprobante'].includes(b.accion)){
   const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
   if(!jwt)return out({error:'Inicia sesión.'},401);
   const {data:{user},error:ue}=await db.auth.getUser(jwt);
   if(ue||!user)return out({error:'Sesión inválida.'},401);
   const {data:admin,error:ae}=await db.from('aja_administradores').select('user_id').eq('user_id',user.id).maybeSingle();
   if(ae||!admin)return out({error:'Acceso denegado.'},403);
   if(b.accion==='config'||b.accion==='configurar'){
    if(b.accion==='configurar'){
     if(!validText(b.llave,2,100)||!validText(b.titular,2,120))return out({error:'Verifica la llave y el nombre del titular.'},400);
     const {error}=await db.from('aja_breb_config').upsert({id:true,llave:b.llave.trim(),titular:b.titular.trim(),actualizado_en:new Date().toISOString()});
     if(error)throw Error('No se pudo guardar la configuración.');
    }
    const {data,error}=await db.from('aja_breb_config').select('llave,titular,actualizado_en').eq('id',true).maybeSingle();
    if(error)throw Error('No se pudo consultar la configuración.');
    return out({modo:'prueba',config:data});
   }
   if(b.accion==='ver_comprobante'){
    if(!uuid.test(b.comprobante_id||''))return out({error:'Comprobante inválido.'},400);
    const {data:i,error}=await db.from('aja_breb_comprobantes_prueba').select('cloudinary_public_id,estado').eq('id',b.comprobante_id).maybeSingle();
    if(error||!i?.cloudinary_public_id||i.estado==='cargando')return out({error:'Comprobante no encontrado.'},404);
    initCloud();
    return out({modo:'prueba',url:cloudinary.utils.private_download_url(i.cloudinary_public_id,'webp',{resource_type:'image',type:'authenticated',expires_at:Math.floor(Date.now()/1000)+300,attachment:false})});
   }
   if(!uuid.test(b.pedido_id||''))return out({error:'Pedido inválido.'},400);
   if(b.accion==='estado_admin'){
    const {data:s,error}=await db.from('aja_breb_sesiones_prueba').select('id,referencia,total_cop,plan_pago,expira_en').eq('pedido_id',b.pedido_id).order('creado_en',{ascending:false}).order('id',{ascending:false}).limit(1).maybeSingle();
    if(error)throw Error('No se pudo consultar la simulación.');
    return out({modo:'prueba',resumen:s?await summary(s,true):null});
   }
   const {data:p,error}=await db.from('aja_pedidos').select('id,referencia,total_cop,plan_pago,estado,por_cotizar').eq('id',b.pedido_id).maybeSingle();
   if(error||!p||p.estado==='cancelada'||p.por_cotizar||Number(p.total_cop)<2||!p.total_cop)return out({error:'Selecciona un pedido de prueba con total confirmado.'},400);
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));
   const insert=await db.from('aja_breb_sesiones_prueba').insert({pedido_id:p.id,referencia:p.referencia,total_cop:p.total_cop,plan_pago:p.plan_pago,token_hash:await hash(token)});
   if(insert.error)throw Error('No se pudo generar el enlace.');
   return out({modo:'prueba',token});
  }
  if(!['consultar','subir'].includes(b.accion)||typeof b.token!=='string'||!/^[a-f0-9]{64}$/.test(b.token))return out({error:'Enlace inválido.'},400);
  const {data:s,error:se}=await db.from('aja_breb_sesiones_prueba').select('id,referencia,total_cop,plan_pago,expira_en').eq('token_hash',await hash(b.token)).gt('expira_en',new Date().toISOString()).maybeSingle();
  if(se||!s)return out({error:'Enlace de prueba inválido o vencido.'},401);
  if(b.accion==='subir'){
   if(!isForm||!(archivo instanceof File)||archivo.type!=='image/webp'||archivo.size<12||archivo.size>600*1024||!allowedPhase.includes(b.finalidad)||!Number.isSafeInteger(b.monto)||b.monto<=0)return out({error:'Archivo o importe inválido.'},400);
   const blob=new Uint8Array(await archivo.arrayBuffer()),dec=new TextDecoder();
   if(dec.decode(blob.subarray(0,4))!=='RIFF'||dec.decode(blob.subarray(8,12))!=='WEBP')return out({error:'Archivo inválido.'},400);
   initCloud();
   const {data:i,error}=await db.rpc('aja_breb_prueba_reservar',{p_sesion:s.id,p_finalidad:b.finalidad,p_monto:b.monto});
   if(error||!i)return out({error:'Ya hay un comprobante o cambió el importe. Actualiza la página.'},409);
   const public_id='aja_pruebas_breb/'+i.id;
   try{
    let binary='';for(let j=0;j<blob.length;j+=8192)binary+=String.fromCharCode(...blob.subarray(j,j+8192));
    const uploaded=await cloudinary.uploader.upload('data:image/webp;base64,'+btoa(binary),{resource_type:'image',type:'authenticated',public_id,overwrite:false,format:'webp',allowed_formats:['webp']});
    if(uploaded.type!=='authenticated'||uploaded.format!=='webp'||uploaded.public_id!==public_id)throw Error('Archivo privado inválido.');
    const update=await db.from('aja_breb_comprobantes_prueba').update({estado:'pendiente',cloudinary_public_id:public_id}).eq('id',i.id).eq('estado','cargando').select('id').single();
    if(update.error||!update.data)throw Error('No se guardó el comprobante.');
   }catch{
    // Si la respuesta de la BD falló, verificar si en realidad se confirmó
    // antes de borrar; ante incertidumbre conservar la reserva e imagen.
    const check=await db.from('aja_breb_comprobantes_prueba').select('estado').eq('id',i.id).maybeSingle();
    if(!check.error&&check.data?.estado==='cargando'){
     try{await cloudinary.uploader.destroy(public_id,{type:'authenticated',resource_type:'image'});await db.from('aja_breb_comprobantes_prueba').delete().eq('id',i.id).eq('estado','cargando');}catch{/* reserva retenida para revisión */}
    }
    return out({error:'No se pudo guardar el comprobante. Actualiza la página y revisa Cloudinary.'},502);
   }
  }
  return out(await summary(s));
 }catch(e){console.warn('aja-breb-prueba error de operación');return out({error:'No se pudo completar la operación de prueba. Revisa la función y sus Secrets.'},502);}
});
