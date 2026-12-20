// Exclusivamente para credenciales de PRUEBA de Checkout Pro via Orders.
// Esta función no crea ni actualiza registros de aja_pagos o de Sheets.
// Desplegar sin el verificador JWT legacy: autenticación explícita del admin
// y acceso al simulador con token aleatorio de 256 bits (guardado como hash).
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
 if(u.protocol!=='https:'||!['www.mercadopago.com.co','mercadopago.com.co','sandbox.mercadopago.com.co','www.mercadopago.com','sandbox.mercadopago.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('URL de checkout no válida.');
 return u.href;
}
function exactAmount(x:unknown,amount:number){return (typeof x==='string'||typeof x==='number')&&/^\d+(\.0{1,2})?$/.test(String(x))&&Number(x)===amount;}
function gross(i:any):number{
 const base=Number(i.monto_cop),fee=Number(i.recargo_cop);
 if(i.recargo_cop==null||!Number.isSafeInteger(base)||!Number.isSafeInteger(fee)||base<=0||fee<0||fee>base)throw Error('No se pudo comprobar el importe de prueba.');
 return base+fee;
}
function validOrder(o:any,i:any){
 if(typeof o.id!=='string'||!/^[-_A-Za-z0-9]{1,128}$/.test(o.id)||o.external_reference!==i.id||o.currency!=='COP'||o.country_code!=='COL'||!exactAmount(o.total_amount,gross(i))||o.live_mode===true||o.type!=='online'||o.processing_mode!=='manual')throw Error('La orden no coincide con el cobro de prueba. No se confirma el pago.');
 if(i.mp_order_id&&o.id!==i.mp_order_id)throw Error('Orden de Mercado Pago no coincide.');
}
function status(o:any,i:any){
 validOrder(o,i);
 if(o.status==='processed'&&o.status_detail==='accredited'){
  if(!exactAmount(o.total_paid_amount,gross(i)))return 'revision';
  const payments=o.transactions?.payments;
  if(!Array.isArray(payments)||payments.length!==1||payments[0].status!=='processed'||payments[0].status_detail!=='accredited'||!exactAmount(payments[0].paid_amount,gross(i)))return 'revision';
  return 'aprobado';
 }
 if(o.status==='refunded'||['refunded','partially_refunded'].includes(o.status_detail)||o.status==='charged_back')return 'reembolsado';
 return ({created:'pendiente',processing:'pendiente',action_required:'pendiente',failed:'rechazado',canceled:'cancelado',expired:'vencido'} as Record<string,string>)[o.status]||'revision';
}

// La firma autentica el identificador de la orden; nunca se confía en
// status ni monto recibidos en el cuerpo de la notificación.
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
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':allowed.has(origin)?origin:'https://ajastudio.online','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 const out=(body:unknown,code=200)=>Response.json(body,{status:code,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||(origin&&!allowed.has(origin)))return out({error:'Solicitud no autorizada'},403);
 try{
  const webhook=new URL(req.url).searchParams.has('webhook')||req.headers.has('x-signature')||new URL(req.url).searchParams.has('data.id');
  const isForm=!webhook&&req.headers.get('content-type')?.startsWith('multipart/form-data');
  const max=webhook?65536:isForm?720000:130000;
  if(Number(req.headers.get('content-length')||0)>max)return out({error:'Solicitud demasiado grande'},413);
  const reader=req.body?.getReader();const chunks:Uint8Array[]=[];let len=0;
  if(!reader)return out({error:'Solicitud inválida'},400);
  while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>max){await reader.cancel();return out({error:'Solicitud demasiado grande'},413);}chunks.push(value)}
  const raw=new Uint8Array(len);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length}
  let b:any,archivo:FormDataEntryValue|null=null;
  try{
   if(isForm){const f=await new Response(raw,{headers:{'Content-Type':req.headers.get('content-type')!}}).formData();b={accion:'subir_breb',token:f.get('token'),finalidad:f.get('finalidad'),total_cobro_cop:Number(f.get('total_cobro_cop'))};archivo=f.get('archivo')}
   else b=JSON.parse(new TextDecoder().decode(raw));
  }catch{return out({error:'Solicitud inválida'},400)}
  if(!b||typeof b!=='object')return out({error:'Solicitud inválida'},400);
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  const access=Deno.env.get('AJA_MP_TEST_ACCESS_TOKEN')?.trim();
  if(!access)return out({error:'Falta AJA_MP_TEST_ACCESS_TOKEN en los Secrets de Supabase.'},503);
  async function mp(path:string,options:RequestInit={}){
    const r=await fetch('https://api.mercadopago.com'+path,{...options,headers:{Authorization:'Bearer '+access,Accept:'application/json','Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(12000)});
    if(!r.ok){console.warn('MP prueba HTTP',r.status);throw Error('Mercado Pago respondió HTTP '+r.status+'. Revisa las credenciales de prueba y la integración Checkout Pro via Orders.');}
    return await r.json();
  }
  async function reconcile(i:any,fromWebhook=false){
    if(!i.mp_order_id)return;
    const observed=new Date().toISOString();
    const o=await mp('/v1/orders/'+encodeURIComponent(i.mp_order_id));
    const estado=status(o,i);
    const stamp=typeof o.last_updated_date==='string'&&Number.isFinite(Date.parse(o.last_updated_date))?new Date(o.last_updated_date).toISOString():null;
    const {error}=await db.rpc('aja_mp_prueba_resultado',{p_intento:i.id,p_order:i.mp_order_id,p_estado:estado,p_observado:observed,p_mp_actualizado:stamp,p_webhook:fromWebhook});
    if(error)throw Error('No se guardó la consulta del pago de prueba.');
  }
  async function verifySession(sid:string){
    const {data,error}=await db.from('aja_mp_intentos_prueba').select('id,monto_cop,recargo_cop,estado,mp_order_id,consultado_en').eq('sesion_id',sid);
    if(error)throw Error('No se pudieron consultar los intentos de prueba.');
    for(const i of data||[]){
      if(!i.mp_order_id)continue;
      if(i.consultado_en&&Date.now()-Date.parse(i.consultado_en)<3000)continue;
      await reconcile(i);
    }
  }
  if(webhook){
    const secret=Deno.env.get('AJA_MP_TEST_WEBHOOK_SECRET')?.trim();
    if(!secret||secret.length<16)return out({error:'Firma de webhook no configurada'},503);
    const id=await signedOrder(req,secret);
    if(!id)return out({error:'Firma inválida'},401);
    // No aceptar notificaciones de producción; no confiar en montos o estado
    // adjuntados al body. Sólo consultar la orden de prueba previamente guardada.
    if(b?.live_mode!==false||b?.type!=='order'||b?.data?.id!==id)return out({error:'No es una notificación de prueba válida'},400);
    const {data:i,error}=await db.from('aja_mp_intentos_prueba').select('id,monto_cop,recargo_cop,mp_order_id,estado').eq('mp_order_id',id).maybeSingle();
    if(error)throw Error('No se pudo identificar la orden de prueba.');
    if(!i)return out({ok:true,modo:'prueba',resultado:'sin coincidencia'});
    await reconcile(i,true);
    return out({ok:true,modo:'prueba',resultado:'orden consultada'});
  }
  if(['crear_enlace','crear_enlace_mixto','verificar_admin','ver_comprobante_mixto','checkout_invitar','checkout_verificar_admin'].includes(b.accion)){
   const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
   if(!jwt)return out({error:'Inicia sesión.'},401);
   const {data:{user},error:ue}=await db.auth.getUser(jwt);
   if(ue||!user)return out({error:'Sesión inválida.'},401);
   const {data:admin,error:ae}=await db.from('aja_administradores').select('user_id').eq('user_id',user.id).maybeSingle();
   if(ae||!admin)return out({error:'Acceso denegado.'},403);
   if(b.accion==='checkout_invitar'){
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    const {error}=await db.from('aja_checkout_invitaciones_prueba').insert({token_hash:await hash(token),creado_por:user.id});
    if(error)throw Error('No se pudo generar la invitación. Verifica la nueva migración.');
    return out({modo:'prueba',token});
   }
   if(b.accion==='checkout_verificar_admin'){
    if(!uuid.test(b.checkout_id||''))return out({error:'Pedido de prueba inválido.'},400);
    const {data:s,error}=await db.from('aja_mp_sesiones_prueba').select('id').eq('web_checkout_id',b.checkout_id).maybeSingle();
    if(error||!s)return out({error:'No se encontró el pedido de prueba.'},404);
    await verifySession(s.id);
    return out({modo:'prueba',ok:true});
   }
   if(b.accion==='ver_comprobante_mixto'){
    if(!uuid.test(b.comprobante_id||''))return out({error:'Comprobante inválido.'},400);
    const {data:i,error}=await db.from('aja_mp_intentos_prueba').select('cloudinary_public_id,estado').eq('id',b.comprobante_id).eq('medio','breb').maybeSingle();
    if(error||!i?.cloudinary_public_id||i.estado==='creado')return out({error:'Comprobante no encontrado.'},404);
    initCloud();
    return out({modo:'prueba',url:cloudinary.utils.private_download_url(i.cloudinary_public_id,'webp',{resource_type:'image',type:'authenticated',expires_at:Math.floor(Date.now()/1000)+300,attachment:false})});
   }
   if(!uuid.test(b.pedido_id||''))return out({error:'Pedido inválido.'},400);
   if(b.accion==='verificar_admin'){
    const {data:s,error}=await db.from('aja_mp_sesiones_prueba').select('id').eq('pedido_id',b.pedido_id).order('creado_en',{ascending:false}).order('id',{ascending:false}).limit(1).maybeSingle();
    if(error)throw Error('No se pudo consultar la simulación.');
    if(s)await verifySession(s.id);
    return out({ok:true,modo:'prueba'});
   }
   const {data:p,error:pe}=await db.from('aja_pedidos').select('id,referencia,total_cop,plan_pago,estado,por_cotizar').eq('id',b.pedido_id).maybeSingle();
   if(pe||!p||p.por_cotizar||p.estado==='cancelada'||p.total_cop<2||!p.total_cop)return out({error:'Selecciona un pedido con total confirmado.'},400);
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));
   const {error}=await db.from('aja_mp_sesiones_prueba').insert({pedido_id:p.id,referencia:p.referencia,total_cop:p.total_cop,plan_pago:p.plan_pago,mixto:b.accion==='crear_enlace_mixto',token_hash:await hash(token)});
   if(error)throw Error('No se creó el enlace. Verifica la migración de pagos de prueba.');
   return out({token,modo:'prueba'});
  }
  if(['checkout_estado','checkout_cotizar','checkout_crear'].includes(b.accion)){
   if(typeof b.token!=='string'||!/^[0-9a-f]{64}$/.test(b.token))return out({error:'Necesitas una invitación privada de prueba.'},401);
   const tokenHash=await hash(b.token);
   const {data:invite,error:ie}=await db.from('aja_checkout_invitaciones_prueba').select('id').eq('token_hash',tokenHash).gt('expira_en',new Date().toISOString()).maybeSingle();
   if(ie||!invite)return out({error:'Invitación inválida o vencida. Genera un enlace nuevo en el taller.'},401);
   const {data:existing,error:ee}=await db.from('aja_checkout_web_pruebas').select('referencia,cotizacion,plan_pago').eq('invitacion_id',invite.id).maybeSingle();
   if(ee)throw Error('No se pudo consultar el pedido de prueba.');
   if(existing)return out({modo:'prueba',creado:true,ya_creado:true,...existing});
   if(b.accion==='checkout_estado')return out({modo:'prueba',creado:false});
   if(!Array.isArray(b.productos)||b.productos.length<1||b.productos.length>20||typeof b.municipio!=='string'||!/^\d{5}$/.test(b.municipio)||!['rural','urbana'].includes(b.area)||typeof b.descuento!=='string'||b.descuento.length>100)return out({error:'Revisa el carrito y el destino.'},400);
   const params={p_productos:b.productos,p_codigo_municipio:b.municipio,p_area:b.area,p_descuento:b.descuento};
   if(b.accion==='checkout_crear'){
    if(!['anticipo','completo'].includes(b.plan)||!b.esperada||typeof b.esperada!=='object')return out({error:'Revisa la cotización antes de confirmar.'},400);
    const {data,error}=await db.rpc('aja_checkout_crear_prueba',{...params,p_hash:tokenHash,p_plan:b.plan,p_esperada:b.esperada});
    if(error)return out({error:'No se pudo confirmar. Revisa las opciones, el destino o genera otra invitación.'},400);
    return out({modo:'prueba',...data});
   }
   const {data,error}=await db.rpc('aja_checkout_cotizar_prueba',params);
   if(error)return out({error:'No pudimos verificar el carrito. Revisa medidas, cantidades, descuento y destino.'},400);
   return out({modo:'prueba',creado:false,cotizacion:data});
  }
  if(!['consultar','pagar','verificar','subir_breb'].includes(b.accion)||typeof b.token!=='string'||!/^[0-9a-f]{64}$/.test(b.token))return out({error:'Enlace inválido.'},400);
  const {data:s,error:se}=await db.from('aja_mp_sesiones_prueba').select('id,referencia,total_cop,plan_pago,expira_en,recargo_bps,mixto').eq('token_hash',await hash(b.token)).gt('expira_en',new Date().toISOString()).maybeSingle();
  if(se||!s)return out({error:'Enlace de prueba inválido o vencido. Genera uno nuevo.'},401);
  const table=db.from('aja_mp_intentos_prueba');
  async function attempts(){
   const {data,error}=await db.from('aja_mp_intentos_prueba').select('id,finalidad,monto_cop,recargo_cop,medio,estado,mp_order_id,checkout_url,creado_en,consultado_en,webhook_en,breb_revisado_en').eq('sesion_id',s.id).order('creado_en');
   if(error)throw Error('No se pudieron consultar los intentos de prueba.');
   return data;
  }
  if(b.accion==='pagar'){
   if(!['anticipo','saldo','completo'].includes(b.finalidad)||!Number.isSafeInteger(b.total_cobro_cop)||b.total_cobro_cop<=0)return out({error:'Actualiza la página para revisar el importe antes de pagar.'},409);
   const {data:i,error}=await db.rpc('aja_mp_prueba_preparar',{p_sesion:s.id,p_finalidad:b.finalidad,p_total_cop:b.total_cobro_cop,p_medio:'mercadopago'});
   if(error||!i)return out({error:'No se pudo preparar el cobro. Actualiza la página y verifica el importe.'},409);
   if(i.estado==='creado'&&!i.mp_order_id){
    if(Date.now()-Date.parse(i.creado_en)>45*60*1000)throw Error('Intento vencido. Genera un enlace nuevo de prueba.');
    // Mismo UUID y mismo cuerpo en cualquier reintento; no se envían datos reales del cliente.
    const title='Ajá Studio PRUEBA - '+i.finalidad;
    const lines=[{title,unit_price:String(i.monto_cop),quantity:1}];
    if(Number(i.recargo_cop)>0)lines.push({title:'Cargo por medio de pago - PRUEBA',unit_price:String(i.recargo_cop),quantity:1});
    const o=await mp('/v1/orders',{method:'POST',headers:{'X-Idempotency-Key':i.id},body:JSON.stringify({type:'online',processing_mode:'manual',capture_mode:'automatic_async',total_amount:String(gross(i)),external_reference:i.id,payer:{email:'prueba@example.com'},items:lines})});
    validOrder(o,i);
    const link=safeCheckout(o.checkout_url);
    // Evita revertir un estado que ya fue consultado por otra petición.
    const update=await table.update({mp_order_id:o.id,checkout_url:link,estado:'pendiente'}).eq('id',i.id).eq('estado','creado').is('mp_order_id',null);
    if(update.error)throw Error('No se pudo guardar el cobro de prueba.');
   }
  }
  if(b.accion==='subir_breb'){
   if(!s.mixto||!isForm||!(archivo instanceof File)||archivo.type!=='image/webp'||archivo.size<12||archivo.size>600*1024||!['anticipo','saldo','completo'].includes(b.finalidad)||!Number.isSafeInteger(b.total_cobro_cop)||b.total_cobro_cop<=0)return out({error:'Archivo o importe inválido.'},400);
   const blob=new Uint8Array(await archivo.arrayBuffer()),dec=new TextDecoder();
   if(dec.decode(blob.subarray(0,4))!=='RIFF'||dec.decode(blob.subarray(8,12))!=='WEBP')return out({error:'El archivo no es WebP.'},400);
   initCloud();
   const {data:i,error}=await db.rpc('aja_mp_prueba_preparar',{p_sesion:s.id,p_finalidad:b.finalidad,p_total_cop:b.total_cobro_cop,p_medio:'breb'});
   if(error||!i||i.medio!=='breb')return out({error:'Ya hay un cobro en curso o cambió el saldo. Actualiza la página.'},409);
   const public_id='aja_pruebas_mixtas/'+i.id;
   try{
    let binary='';for(let j=0;j<blob.length;j+=8192)binary+=String.fromCharCode(...blob.subarray(j,j+8192));
    const uploaded=await cloudinary.uploader.upload('data:image/webp;base64,'+btoa(binary),{resource_type:'image',type:'authenticated',public_id,overwrite:false,format:'webp',allowed_formats:['webp']});
    if(uploaded.type!=='authenticated'||uploaded.format!=='webp'||uploaded.public_id!==public_id)throw Error('Archivo privado inválido.');
    const update=await db.from('aja_mp_intentos_prueba').update({estado:'pendiente',cloudinary_public_id:public_id}).eq('id',i.id).eq('medio','breb').eq('estado','creado').select('id').single();
    if(update.error||!update.data)throw Error('No se guardó el comprobante.');
   }catch{
    const check=await db.from('aja_mp_intentos_prueba').select('estado,medio').eq('id',i.id).maybeSingle();
    if(!check.error&&check.data?.estado==='creado'&&check.data.medio==='breb'){
     try{await cloudinary.uploader.destroy(public_id,{type:'authenticated',resource_type:'image'});await db.from('aja_mp_intentos_prueba').delete().eq('id',i.id).eq('medio','breb').eq('estado','creado');}catch{/* mantener reserva si no se pudo confirmar limpieza */}
    }
    return out({error:'No se pudo guardar el comprobante. Actualiza la página.'},502);
   }
  }
  if(b.accion==='verificar')await verifySession(s.id);
  const items=await attempts();
  const pagado=items.filter(i=>i.estado==='aprobado').reduce((n,i)=>n+Number(i.monto_cop),0);
  const rate=Number(s.recargo_bps);
  if(!Number.isInteger(rate)||rate<0||rate>10000)throw Error('No se pudo comprobar la tarifa de prueba.');
  const saldo=Number(s.total_cop)-pagado;
  const last=items.at(-1);
  let quote=null,options=null;
  if(saldo>0&&!items.some(i=>['rechazado','cancelado','vencido','reembolsado','revision'].includes(i.estado))){
   if(last&&['creado','pendiente'].includes(last.estado))quote={medio:last.medio,finalidad:last.finalidad,monto_cop:Number(last.monto_cop),recargo_cop:Number(last.recargo_cop),total_cobro_cop:gross(last)};
   else {
    const finalidad=s.plan_pago==='completo'?'completo':last?'saldo':'anticipo';
    const monto=finalidad==='anticipo'?Math.ceil(Number(s.total_cop)/2):saldo;
    const recargo=Math.floor((monto*rate+5000)/10000);
    quote={medio:'mercadopago',finalidad,monto_cop:monto,recargo_cop:recargo,total_cobro_cop:monto+recargo};
    if(s.mixto)options={mercadopago:quote,breb:{medio:'breb',finalidad,monto_cop:monto,recargo_cop:0,total_cobro_cop:monto}};
   }
  }
  const fees=items.filter(i=>i.estado==='aprobado').reduce((n,i)=>n+Number(i.recargo_cop),0);
  return out({modo:'prueba',mixto:s.mixto,referencia:s.referencia,total_cop:s.total_cop,plan_pago:s.plan_pago,recargo_bps:rate,pagado_cop:pagado,recargo_pagado_cop:fees,total_cobrado_cop:pagado+fees,saldo_cop:saldo,cotizacion:quote,opciones:options,intentos:items.map(i=>({medio:i.medio,finalidad:i.finalidad,monto_cop:i.monto_cop,recargo_cop:i.recargo_cop,total_cobro_cop:gross(i),estado:i.estado,webhook_en:i.webhook_en,breb_revisado_en:i.breb_revisado_en,checkout_url:i.estado==='pendiente'&&i.checkout_url?safeCheckout(i.checkout_url):null}))});
 }catch(e){const m=e instanceof Error?e.message:'';console.warn('aja-mp-prueba',m.startsWith('Mercado Pago respondió HTTP')?m:'error de operación');return out({error:m.startsWith('Mercado Pago respondió HTTP')||m.startsWith('No se ')||m.startsWith('Intento vencido')||m.startsWith('La orden no coincide')?m:'No se pudo realizar la operación de prueba. Verifica la función y sus Secrets.'},502);}
});
