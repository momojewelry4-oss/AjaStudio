// Cobros de pedidos reales. Cerrado hasta activación explícita en base de datos.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1';
import {v2 as cloudinary} from 'npm:cloudinary@2.8.0';
function initCloud(){
 const cloud_name=Deno.env.get('AJA_CLOUDINARY_CLOUD_NAME'),api_key=Deno.env.get('AJA_CLOUDINARY_API_KEY'),api_secret=Deno.env.get('AJA_CLOUDINARY_API_SECRET');
 if(!cloud_name||!api_key||!api_secret)throw Error('No se configuró Cloudinary.');
 cloudinary.config({cloud_name,api_key,api_secret,secure:true});
}
const allowed=new Set(['https://ajastudio.online','https://www.ajastudio.online','http://localhost:5173','http://localhost:4173']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
async function hash(token:string){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))))}
function safeCheckout(url:unknown):string{
 if(typeof url!=='string')throw Error('Mercado Pago no devolvió una URL de checkout.');
 const u=new URL(url);
 if(u.protocol!=='https:'||!['www.mercadopago.com.co','mercadopago.com.co','www.mercadopago.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('URL de checkout no válida.');
 return u.href;
}
function exactAmount(x:unknown,amount:number){return (typeof x==='string'||typeof x==='number')&&/^\d+(\.0{1,2})?$/.test(String(x))&&Number(x)===amount;}
function gross(i:any):number{
 const base=Number(i.monto_cop),fee=Number(i.recargo_cop);
 if(i.recargo_cop==null||!Number.isSafeInteger(base)||!Number.isSafeInteger(fee)||base<=0||fee<0||fee>base)throw Error('No se pudo comprobar el importe.');
 return base+fee;
}
async function signedOrder(req:Request,secret:string,now=Date.now()):Promise<string|null>{
 const q=new URL(req.url).searchParams;
 const ids=q.getAll('data.id'),types=q.getAll('type');
 if(ids.length!==1||types.length!==1||types[0]!=='order'||!/^[-_A-Za-z0-9]{1,128}$/.test(ids[0]))return null;
 const id=ids[0],rid=req.headers.get('x-request-id')||'';
 if(!/^[-_A-Za-z0-9]{1,128}$/.test(rid))return null;
 const header=req.headers.get('x-signature')||'';
 if(header.length>512)return null;
 const parts=header.split(',').map(t=>t.trim());
 const tsParts=parts.filter(t=>t.startsWith('ts=')),vParts=parts.filter(t=>t.startsWith('v1='));
 if(tsParts.length!==1||vParts.length!==1)return null;
 const ts=tsParts[0].slice(3),v=vParts[0].slice(3);
 if(!/^\d{10}(\d{3})?$/.test(ts)||! /^[a-fA-F0-9]{64}$/.test(v))return null;
 const millis=Number(ts)*(ts.length===10?1000:1);
 if(Math.abs(now-millis)>300000)return null;
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const bytes=Uint8Array.from(v.match(/../g)!,piece=>parseInt(piece,16));
 // MP documenta el ID normalizado a minúsculas; se admite también el ID
 // literal firmado, siempre vinculando la firma al identificador recibido.
 for(const form of new Set([id.toLowerCase(),id])){
  if(await crypto.subtle.verify('HMAC',key,bytes,enc.encode('id:'+form+';request-id:'+rid+';ts:'+ts+';')))return id;
 }
 return null;
}
function validOrder(o:any,i:any){
 if(typeof o.id!=='string'||!/^[-_A-Za-z0-9]{1,128}$/.test(o.id)||/^ORDTST/i.test(o.id)||o.live_mode===false||o.external_reference!==i.id||o.currency!=='COP'||o.country_code!=='COL'||!exactAmount(o.total_amount,gross(i))||o.type!=='online'||o.processing_mode!=='manual'||(i.referencia_proveedor&&i.referencia_proveedor!==o.id))throw Error('Orden no coincide');
}
const validId=(v:any)=>typeof v==='string'&&uuid.test(v);
const validOrderId=(v:any)=>typeof v==='string'&&/^[-_A-Za-z0-9]{1,128}$/.test(v)&&!/^ORDTST/i.test(v);
const liveSecret=()=>Deno.env.get('AJA_MP_PROD_ACCESS_TOKEN')?.trim()||'';
const secretOK=()=>!!liveSecret()&&!/^TEST/i.test(liveSecret())&&liveSecret()!==Deno.env.get('AJA_MP_TEST_ACCESS_TOKEN')?.trim();
const webhookSecret=()=>Deno.env.get('AJA_MP_PROD_WEBHOOK_SECRET')?.trim()||'';
// La firma HMAC puede ser la misma para ambos ambientes de una aplicación.
// El token de acceso, el identificador de orden, live_mode y la verificación
// independiente de la transacción siguen separando pruebas y producción.
const webhookOK=()=>webhookSecret().length>=16;
const publicaLista=()=>!!Deno.env.get('AJA_TURNSTILE_SITE_KEY')?.trim()&&!!Deno.env.get('AJA_TURNSTILE_SECRET')?.trim();
const permitido=(c:any,pid:string)=>!!c.habilitado&&(c.modo==='operativo'||(c.modo==='piloto'&&c.pedido_piloto===pid));

async function mp(path:string,options:RequestInit={}){
 if(!secretOK())throw Error('Credenciales reales no configuradas');
 const r=await fetch('https://api.mercadopago.com'+path,{...options,headers:{Authorization:'Bearer '+liveSecret(),Accept:'application/json','Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Mercado Pago HTTP '+r.status);
 return await r.json();
}
// Preflight voluntario de administradores. Solo GET; no crea órdenes ni devuelve PII.
async function comprobarConexion(){
 const result={token_aceptado:false,pais_colombia:false,cuenta_prueba_detectada:false,api_medios_ok:false,tarjetas_disponibles:false,webhook_configurado:webhookOK(),detalle:''};
 if(!secretOK()){result.detalle='Access Token de producción no configurado o coincide con el de prueba.';return result}
 try{
  const r=await fetch('https://api.mercadolibre.com/users/me',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+liveSecret(),Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(!r.ok){result.detalle='Consulta de cuenta: HTTP '+r.status;return result}
  const u=await r.json();
  result.token_aceptado=!!u.id;
  result.pais_colombia=u.site_id==='MCO'&&(!u.country_id||u.country_id==='CO');
  result.cuenta_prueba_detectada=Array.isArray(u.tags)&&u.tags.includes('test_user');
  if(!result.token_aceptado||!result.pais_colombia||result.cuenta_prueba_detectada){result.detalle='Revisa que el Access Token sea el de tu comercio colombiano de producción.';return result}
  const list=await mp('/v1/payment_methods',{method:'GET',redirect:'error'});
  result.api_medios_ok=Array.isArray(list);
  result.tarjetas_disponibles=Array.isArray(list)&&list.some(x=>['credit_card','debit_card'].includes(x.payment_type_id)&&x.status==='active');
  result.detalle=result.api_medios_ok&&result.tarjetas_disponibles?'Conexión de lectura correcta. No se ha creado ni autorizado ningún cobro.':'No se encontraron tarjetas activas en la consulta; revisa el comercio.';
 }catch(e){result.detalle=e instanceof Error&&/^Mercado Pago HTTP \d{3}$/.test(e.message)?e.message:'No se pudo completar la consulta de lectura.'}
 return result;
}
async function orderStatus(o:any,i:any){
 validOrder(o,i);
 if(o.status==='processed'&&o.status_detail==='accredited'){
  if(!exactAmount(o.total_paid_amount,gross(i)))return 'en_disputa';
  const pp=o.transactions?.payments;
  if(!Array.isArray(pp)||pp.length!==1||pp[0].status!=='processed'||pp[0].status_detail!=='accredited'||!exactAmount(pp[0].paid_amount,gross(i)))return 'en_disputa';
  const id=String(pp[0].reference?.id??'');
  if(!/^\d{1,30}$/.test(id))return 'en_disputa';
  const p=await mp('/v1/payments/'+id);
  // El estado del proveedor de prueba jamás puede abonar el pedido real.
  if(String(p.id)!==id||p.live_mode!==true||p.status!=='approved'||p.currency_id!=='COP'||!exactAmount(p.transaction_amount,gross(i))||(p.external_reference!=null&&p.external_reference!==i.id)||Number(p.transaction_amount_refunded||0)!==0)return 'en_disputa';
  return 'aprobado';
 }
 if(['charged_back','refunded','partially_refunded'].some(x=>o.status===x||o.status_detail===x))return 'en_disputa';
 return ({created:'pendiente',processing:'pendiente',action_required:'pendiente',failed:'rechazado',canceled:'cancelado',expired:'expirado'} as Record<string,string>)[o.status]||'en_disputa';
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':allowed.has(origin)?origin:'https://ajastudio.online','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 const out=(b:unknown,code=200)=>Response.json(b,{status:code,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||(origin&&!allowed.has(origin)))return out({error:'Solicitud no autorizada'},403);
 const webhook=new URL(req.url).searchParams.has('webhook')||req.headers.has('x-signature')||new URL(req.url).searchParams.has('data.id');
 try{
  const form=!webhook&&req.headers.get('content-type')?.startsWith('multipart/form-data');
  const limit=form?655360:32768;
  if(Number(req.headers.get('content-length')||0)>limit)return out({error:'Archivo demasiado grande'},413);
  const reader=req.body?.getReader();if(!reader)return out({error:'Solicitud inválida'},400);
  const chunks:Uint8Array[]=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();return out({error:'Archivo demasiado grande'},413)}chunks.push(value)}
  const raw=new Uint8Array(size);let offset=0;for(const c of chunks){raw.set(c,offset);offset+=c.length}
  let b:any,file:FormDataEntryValue|null=null;
  try{if(form){const f=await new Response(raw,{headers:{'Content-Type':req.headers.get('content-type')!}}).formData();b={accion:'subir_breb',token:f.get('token'),pago_id:f.get('pago_id')};file=f.get('archivo')}else b=JSON.parse(new TextDecoder().decode(raw));}catch{return out({error:'Solicitud inválida'},400)}
  if(!b||typeof b!=='object')return out({error:'Solicitud inválida'},400);
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  async function get(p:PromiseLike<any>){const {data,error}=await p;if(error)throw Error('No se pudo consultar o guardar en la base de datos');return data}
  async function config(){const c=await get(db.from('aja_portal_config').select('*').eq('id',true).single());return {...c,mp_listo:secretOK()&&webhookOK(),breb_listo:!!await get(db.from('aja_breb_config').select('id').eq('id',true).maybeSingle())}}
  async function attempts(pid:string){
   const rows=await get(db.from('aja_pagos').select('id,finalidad,proveedor,medio_manual,estado,monto_cop,recargo_cop,referencia_proveedor,creado_en').eq('pedido_id',pid).order('creado_en'));
   const ids=rows.map((r:any)=>r.id);
   const cs=ids.length?await get(db.from('aja_portal_cobros').select('*').in('pago_id',ids)):[];
   return rows.map((r:any)=>({...r,...(cs.find((c:any)=>c.pago_id===r.id)||{}),id:r.id}));
  }
  async function reconcile(i:any,o:any,wh=false,link:string|null=null){
   const obs=new Date().toISOString();
   const estado=await orderStatus(o,i);
   const stamp=typeof o.last_updated_date==='string'&&Number.isFinite(Date.parse(o.last_updated_date))?new Date(o.last_updated_date).toISOString():null;
   await get(db.rpc('aja_portal_mp_resultado',{p_id:i.id,p_order:o.id,p_estado:estado,p_observado:obs,p_stamp:stamp,p_checkout:link,p_webhook:wh}));
  }
  if(webhook){
   if(!secretOK()||!webhookOK())return out({error:'Webhook no configurado'},503);
   const id=await signedOrder(req,webhookSecret());
   if(!id||!validOrderId(id))return out({error:'Firma inválida'},401);
   if(b.live_mode!==true||b.type!=='order'||b.data?.id!==id)return out({error:'Notificación no real'},400);
   const o=await mp('/v1/orders/'+encodeURIComponent(id));
   if(o.id!==id||!validId(o.external_reference))return out({ok:true});
   const i=await get(db.from('aja_pagos').select('id,monto_cop,recargo_cop,referencia_proveedor,proveedor').eq('id',o.external_reference).maybeSingle());
   if(!i||i.proveedor!=='mercado_pago'||!await get(db.from('aja_portal_cobros').select('pago_id').eq('pago_id',i.id).eq('medio','mercadopago').maybeSingle()))return out({ok:true});
   await reconcile(i,o,true);return out({ok:true});
  }
  if(['diagnostico','comprobar_conexion','lanzamiento_estado','lanzamiento_configurar','lanzamiento_publica','lanzamiento_info','estado_admin','generar_enlace','verificar_admin','vincular_orden'].includes(b.accion)){
   const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
   if(!jwt)return out({error:'Inicia sesión'},401);
   const {data:{user},error}=await db.auth.getUser(jwt);
   if(error||!user)return out({error:'Sesión inválida'},401);
   if(!await get(db.from('aja_administradores').select('user_id').eq('user_id',user.id).maybeSingle()))return out({error:'Acceso denegado'},403);
   const c=await config();
   if(b.accion==='lanzamiento_info'){
    if(b.confirmar_publicacion!==true)return out({error:'Confirma que estos datos se mostrarán públicamente.'},400);
    const r=await db.rpc('aja_portal_info_config',{p_admin:user.id,p_info:b.info});
    if(r.error)return out({error:r.error.message},409);
   }
   if(b.accion==='lanzamiento_publica'){
    if(typeof b.activar!=='boolean'||(b.activar&&(!publicaLista()||b.privacidad_confirmada!==true)))return out({error:'Configura Turnstile y confirma las condiciones de privacidad antes de abrir las solicitudes.'},409);
    await get(db.rpc('aja_portal_solicitudes_config',{p_admin:user.id,p_activar:b.activar}));
   }
   if(b.accion==='lanzamiento_configurar'){
    if(!['cerrado','piloto','operativo'].includes(b.modo)||typeof b.mercado_pago!=='boolean'||typeof b.breb!=='boolean'||![0,500].includes(b.recargo_bps)||typeof b.recargo_confirmado!=='boolean')return out({error:'Configuración inválida'},400);
    if(b.modo!=='cerrado'){
     if(b.mercado_pago){
      const check=await comprobarConexion();
      if(!check.webhook_configurado||!check.token_aceptado||!check.pais_colombia||check.cuenta_prueba_detectada||!check.api_medios_ok||!check.tarjetas_disponibles)return out({error:'La comprobación de Mercado Pago no pasó. '+check.detalle},409);
     }
     if(b.breb&&(!c.breb_listo||b.breb_confirmado!==true))return out({error:'Confirma que la llave y el titular corresponden a tu cuenta receptora.'},409);
    }
    const r=await db.rpc('aja_portal_configurar',{p_admin:user.id,p_modo:b.modo,p_pedido:validId(b.pedido_piloto)?b.pedido_piloto:null,p_mp:b.mercado_pago,p_breb:b.breb,p_recargo:b.recargo_bps,p_recargo_confirmado:b.recargo_confirmado,p_publica:!!c.solicitudes_publicas,p_confirmacion:b.confirmacion});
    if(r.error)return out({error:r.error.message||'No se pudo configurar el lanzamiento.'},409);
   }
   if(['lanzamiento_estado','lanzamiento_configurar','lanzamiento_publica','lanzamiento_info'].includes(b.accion)){
    const current=await config(),rate=[0,500].includes(b.recargo_bps)?b.recargo_bps:current.recargo_bps;
    const evidencia=await get(db.rpc('aja_portal_evidencia',{p_recargo:rate}));
    return out({modo:current.modo,habilitado:current.habilitado,pedido_piloto:current.pedido_piloto,mercado_pago:current.mercado_pago,breb:current.breb,recargo_bps:current.recargo_bps,mp_listo:current.mp_listo,breb_listo:current.breb_listo,solicitudes_publicas:current.solicitudes_publicas,turnstile_listo:publicaLista(),evidencia,tarifa_evidencia:rate,info_comercial:current.info_comercial});
   }
   if(b.accion==='comprobar_conexion')return out({...(await comprobarConexion()),cobros_habilitados:c.habilitado,breb_configurado:c.breb_listo,recargo_bps:c.recargo_bps});
   if(b.accion==='diagnostico')return out({habilitado:c.habilitado,mercado_pago:c.mercado_pago,breb:c.breb,token_configurado:secretOK(),webhook_configurado:webhookOK(),breb_configurado:c.breb_listo,recargo_bps:c.recargo_bps});
   if(!validId(b.pedido_id))return out({error:'Pedido inválido'},400);
   const q=await get(db.rpc('aja_portal_importe',{p_pedido:b.pedido_id}));
   if(b.accion==='generar_enlace'){
    if(q.total_cop==null||q.estado==='cancelada')return out({error:'Confirma el pedido antes de generar un enlace'},409);
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    await get(db.from('aja_accesos_pedido').insert({pedido_id:b.pedido_id,token_hash:await hash(token),expira_en:new Date(Date.now()+180*86400000).toISOString()}));
    return out({token,habilitado:permitido(c,b.pedido_id)});
   }
   let items=await attempts(b.pedido_id);
   if(b.accion==='verificar_admin'||b.accion==='vincular_orden'){
    const i=items.find((x:any)=>x.id===b.pago_id&&x.medio==='mercadopago');
    const id=b.accion==='vincular_orden'?b.orden:i?.referencia_proveedor;
    if(!i||!validOrderId(id))return out({error:'Orden no identificada'},400);
    await reconcile(i,await mp('/v1/orders/'+encodeURIComponent(id)));
    items=await attempts(b.pedido_id);
   }
   return out({habilitado:permitido(c,b.pedido_id),modo:c.modo,mp_listo:c.mp_listo,breb_listo:c.breb_listo,recargo_bps:c.recargo_bps,importe:await get(db.rpc('aja_portal_importe',{p_pedido:b.pedido_id})),intentos:items.filter((i:any)=>i.medio).map((i:any)=>({id:i.id,medio:i.medio,finalidad:i.finalidad,estado:i.estado,monto_cop:i.monto_cop,recargo_cop:i.recargo_cop,referencia_proveedor:i.referencia_proveedor,comprobante_id:i.comprobante_id,webhook_en:i.webhook_en}))});
  }
  if(!['estado','pagar','verificar','subir_breb'].includes(b.accion)||typeof b.token!=='string'||!/^[a-f0-9]{64}$/.test(b.token))return out({error:'Enlace inválido'},401);
  const h=await hash(b.token);
  const a=await get(db.from('aja_accesos_pedido').select('pedido_id').eq('token_hash',h).is('revocado_en',null).gt('expira_en',new Date().toISOString()).maybeSingle());
  if(!a){
   if(b.accion==='estado'){const s=await get(db.from('aja_solicitudes_web').select('estado,referencia').eq('token_hash',h).gt('expira_en',new Date().toISOString()).maybeSingle());if(s&&s.estado==='recibida')return out({esperando_registro:true,referencia:s.referencia})}
   return out({error:'Enlace inválido o vencido. Solicita uno nuevo al taller.'},401);
  }
  const c=await config();
  if(b.accion==='pagar'){
   if(!permitido(c,a.pedido_id)||!(b.medio==='mercadopago'&&c.mercado_pago&&c.mp_listo||b.medio==='breb'&&c.breb&&c.breb_listo))return out({error:'Este medio de pago aún no está habilitado.'},409);
   if(b.condiciones_confirmadas!==true)return out({error:'Revisa y confirma las condiciones del pedido antes de pagar.'},409);
   if(!['anticipo','saldo','completo'].includes(b.finalidad)||!Number.isSafeInteger(b.total_cobro_cop)||b.total_cobro_cop<=0)return out({error:'Actualiza y revisa el importe'},409);
   const {data:i,error}=await db.rpc('aja_portal_reservar',{p_hash:h,p_medio:b.medio,p_finalidad:b.finalidad,p_cobro:b.total_cobro_cop,p_email:typeof b.email==='string'?b.email:null});
   if(error||!i)return out({error:'No se pudo preparar el pago. Revisa el importe, correo y cobros pendientes.'},409);
   if(i.medio==='mercadopago'&&!i.referencia_proveedor&&i.estado==='creado'){
    if(Date.now()-Date.parse(i.creado_en)>45*60*1000)return out({error:'Este intento necesita conciliación por el taller. No vuelvas a pagar.'},409);
    if(!await get(db.rpc('aja_portal_permite',{p_pedido:a.pedido_id,p_medio:'mercadopago'})))return out({error:'Cobros pausados; consulta al taller.'},409);
    const lines=[{title:'Ajá Studio - '+i.finalidad,unit_price:String(i.monto_cop),quantity:1}];
    if(Number(i.recargo_cop)>0)lines.push({title:'Cargo por medio de pago',unit_price:String(i.recargo_cop),quantity:1});
    const o=await mp('/v1/orders',{method:'POST',headers:{'X-Idempotency-Key':i.id},body:JSON.stringify({type:'online',processing_mode:'manual',capture_mode:'automatic_async',total_amount:String(gross(i)),external_reference:i.id,payer:{email:i.payer_email},items:lines})});
    validOrder(o,i);const link=safeCheckout(o.checkout_url);
    await reconcile(i,o,false,link);
   }
  }
  if(b.accion==='verificar'){
   for(const i of await attempts(a.pedido_id))if(i.medio==='mercadopago'&&validOrderId(i.referencia_proveedor)&&['creado','pendiente','aprobado'].includes(i.estado)&&(!i.observado_en||Date.now()-Date.parse(i.observado_en)>5000))await reconcile(i,await mp('/v1/orders/'+encodeURIComponent(i.referencia_proveedor)));
  }
  if(b.accion==='subir_breb'){
   if(!validId(b.pago_id)||!(file instanceof File)||file.type!=='image/webp'||file.size<12||file.size>600*1024)return out({error:'Comprobante inválido'},400);
   const bytes=new Uint8Array(await file.arrayBuffer()),dec=new TextDecoder();
   if(dec.decode(bytes.slice(0,4))!=='RIFF'||dec.decode(bytes.slice(8,12))!=='WEBP')return out({error:'Selecciona una imagen WebP válida'},400);
   initCloud();const reserva=crypto.randomUUID();
   const l=await get(db.rpc('aja_portal_breb_carga',{p_hash:h,p_pago:b.pago_id,p_reserva:reserva}));
   if(!l.lista){
    try{
     let binary='';for(let j=0;j<bytes.length;j+=8192)binary+=String.fromCharCode(...bytes.subarray(j,j+8192));
     let r:any;
     try{r=await cloudinary.uploader.upload('data:image/webp;base64,'+btoa(binary),{resource_type:'image',type:'authenticated',public_id:l.public_id,overwrite:false,format:'webp',allowed_formats:['webp']})}
     catch{r=await cloudinary.api.resource(l.public_id,{resource_type:'image',type:'authenticated'})}
     if(r.type!=='authenticated'||r.format!=='webp'||r.public_id!==l.public_id)throw Error('Archivo inválido');
     if(!await get(db.rpc('aja_portal_breb_foto',{p_pago:b.pago_id,p_reserva:reserva,p_ok:true})))throw Error('No se pudo registrar');
    }catch{await get(db.rpc('aja_portal_breb_foto',{p_pago:b.pago_id,p_reserva:reserva,p_ok:false}));return out({error:'No pudimos guardar el comprobante. Reintenta o contacta al taller.'},502)}
   }
  }
  const q=await get(db.rpc('aja_portal_importe',{p_pedido:a.pedido_id}));
  const rows=await attempts(a.pedido_id),active=rows.find((i:any)=>['creado','pendiente'].includes(i.estado));
  const options:any={};
  if(!active&&permitido(c,a.pedido_id)&&q.monto_cop>0&&(c.modo!=='piloto'||Number(q.total_cop)<=20000)){
   const m=Number(q.monto_cop),fee=Math.floor((m*c.recargo_bps+5000)/10000);
   if(c.mercado_pago&&c.mp_listo)options.mercadopago={medio:'mercadopago',finalidad:q.finalidad,monto_cop:m,recargo_cop:fee,total_cobro_cop:m+fee};
   if(c.breb&&c.breb_listo)options.breb={medio:'breb',finalidad:q.finalidad,monto_cop:m,recargo_cop:0,total_cobro_cop:m};
  }
  const resumen=active&&active.medio?{id:active.id,medio:active.medio,finalidad:active.finalidad,estado:active.estado,monto_cop:Number(active.monto_cop),recargo_cop:Number(active.recargo_cop),total_cobro_cop:gross(active),checkout_url:permitido(c,a.pedido_id)&&c.mercado_pago&&c.mp_listo&&active.estado==='pendiente'&&active.checkout_url?safeCheckout(active.checkout_url):null,breb_llave:permitido(c,a.pedido_id)&&c.breb&&active.estado==='creado'?active.breb_llave:null,breb_titular:permitido(c,a.pedido_id)&&c.breb&&active.estado==='creado'?active.breb_titular:null,reintentar:permitido(c,a.pedido_id)&&c.mercado_pago&&c.mp_listo&&active.medio==='mercadopago'&&!active.referencia_proveedor}:null;
  const p=await get(db.from('aja_productos').select('id,linea,estilo,medida_cm,cantidad,detalles,precio_figura_cop,precio_mascotica_cop').eq('pedido_id',a.pedido_id).order('posicion'));
  const acc=p.length?await get(db.from('aja_accesorios').select('producto_id,cantidad,precio_unitario_cop').in('producto_id',p.map((x:any)=>x.id))):[];
  const o=await get(db.from('aja_pedidos').select('subtotal_cop,descuento_cop,costo_envio_cop').eq('id',a.pedido_id).single());
  return out({...q,info_comercial:c.info_comercial,desglose:o,productos:p.map((x:any)=>({linea:x.linea,estilo:x.estilo,medida_cm:x.medida_cm,cantidad:x.cantidad,total_linea_cop:Number(x.detalles?.precio_figura_linea_cop??(Number(x.precio_figura_cop||0)*x.cantidad))+Number(x.detalles?.precio_mascota_linea_cop??(Number(x.precio_mascotica_cop||0)*x.cantidad))+Number(x.detalles?.precio_accesorios_linea_cop??acc.filter((a:any)=>a.producto_id===x.id).reduce((n:number,a:any)=>n+Number(a.precio_unitario_cop)*Number(a.cantidad),0))})),habilitado:permitido(c,a.pedido_id),activo:resumen,cobro_externo:!!active&&!active.medio,opciones:options,recargo_bps:c.recargo_bps,intentos:rows.filter((i:any)=>i.medio).map((i:any)=>({id:i.id,medio:i.medio,finalidad:i.finalidad,estado:i.estado,monto_cop:i.monto_cop,recargo_cop:i.recargo_cop}))});
 }catch(e){console.warn('aja-pago-real: operación no completada');return out({error:'No se pudo completar la operación. No repitas un pago ya realizado; consulta al taller.'},502)}
});
