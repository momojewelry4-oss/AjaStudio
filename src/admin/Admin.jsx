import Cupos from './Cupos.jsx';
import Tasas from './Tasas.jsx';
import {lazy,Suspense} from 'react';
const Centro=lazy(()=>import('./Centro.jsx'));
import {imprimir} from '../impresion.mjs';
import Papeleria from '../Papeleria';
import {useState,useEffect,useMemo} from 'react';
import {supabase,DEMO,cargarDatos} from './cliente';
import {ejemplo} from './demo';
import {imagenUrl} from '../imagenes';
import NuevoPedido,{AbonoManual,medios,canales} from './NuevoPedido';
import IdentificacionPedido from './IdentificacionPedido';
import CodigoSeguimiento from './CodigoSeguimiento';
import LimpiezaPedido,{LimpiezaPendiente} from './LimpiezaPedido';
import FotosPedido,{FotoMiniatura} from './FotosPedido';
import PagosPrueba from './PagosPrueba';
import PagosReales from './PagosReales';
import LanzamientoPagos from './LanzamientoPagos';
import CheckoutWebPrueba from './CheckoutWebPrueba';
import SolicitudesWeb from './SolicitudesWeb.jsx';
import BrebPrueba,{ConfigBreb} from './BrebPrueba';
import {GestionPedido,ResponsableFiltro,responsableNombre} from './GestionPedido';
const MONEDA=new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0});
const dinero=v=>v==null?'Por cotizar':MONEDA.format(Number(v));
const fecha=v=>v?new Date(v.length===10?v+'T12:00:00-05:00':v).toLocaleDateString('es-CO',{day:'numeric',month:'short',year:'numeric',timeZone:'America/Bogota'}):'Sin fecha';
const hoy=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const estados={por_confirmar:'Por confirmar',por_imprimir:'Por imprimir',impreso:'Impreso',pintando:'Pintando',acabados:'Últimos detalles',embalaje:'En embalaje',esperando_pago:'Esperando pago',enviada:'Enviado',entregada:'Entregado',cancelada:'Cancelado'};
const pasos=['por_imprimir','impreso','pintando','acabados','embalaje','esperando_pago','enviada'];
function proximaEtapa(p,s){switch(p.estado){case 'por_confirmar':return 'por_imprimir';case 'por_imprimir':return 'impreso';case 'impreso':return 'pintando';case 'pintando':return 'acabados';case 'acabados':return 'embalaje';case 'embalaje':return Number(s.saldo_cop)===0&&s.saldo_cop!=null?'enviada':'esperando_pago';case 'esperando_pago':return 'enviada';case 'enviada':return 'entregada';default:return null}}
const nav=[['inicio','Mi taller','⌂'],['pedidos','Pedidos','▤'],['solicitudes','Solicitudes web','✉'],['produccion','Producción','✿'],['pagos','Pagos','◈'],['calendario','Calendario','▦'],['clientes','Clientes','♡'],['impresion','Centro de impresión','▧'],['precios','Precios y envíos','₱'],['reportes','Reportes','↗']];
const etiquetasPrecio={individualPorCm:'Figura individual por cm',pareja7_5cm:'Parejita S · 7,5 cm',pareja12cm:'Parejita a 12 cm',mascotaAdicionalS:'Mascotica adicional S',mascotaAdicionalM:'Mascotica adicional M',bonitosYGorditos:'Bonitos y Gorditos',cabezoncitos:'Cabezoncitos',conversionFiguraLlavero:'Conversión en llavero',accesorio:'Llavero personalizado'};
const limpiar=v=>String(v??'').replace(/^[\s\uFEFF]*[=+\-@]/,"'$&");
function descargarCSV(registros){
 const cabecera=['Referencia','Estado','Cliente','Canal','Responsable','Fecha','Total COP','Descuento COP','Pagado COP','Saldo COP'];
 const filas=[cabecera,...registros].map(f=>f.map(v=>'"'+limpiar(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF',filas],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='AjáStudio-pedidos.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Logo(){return <div className="t-logo" aria-label="Ajá Studio">ajá<span>STUDIO</span></div>}
function Estado({e}){return <span className={'t-badge t-'+e}>{estados[e]||e}</span>}
function Vacio({titulo='Todavía no hay pedidos',texto='Aquí verás la información cuando conectemos los pedidos de la tienda.'}){return <div className="t-empty"><span>✿</span><h3>{titulo}</h3><p>{texto}</p></div>}
function Tabla({headers,rows}){return rows.length?<div className="t-table-scroll"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div>:<Vacio/>}
function App(){
 const [session,setSession]=useState(DEMO?{demo:true}:null);
 const [data,setData]=useState(DEMO?structuredClone(ejemplo):null);
 const [imprimirId,seleccionImpresion]=useState(null);
 const [page,setPage]=useState('inicio');
 const [nuevo,setNuevo]=useState(false);
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const [toast,setToast]=useState('');
 const [search,setSearch]=useState('');
 const [filtro,setFiltro]=useState('vigentes');
 const [responsable,setResponsable]=useState('todos');
 const [selected,setSelected]=useState(null);
 const [desde,setDesde]=useState(hoy);const [hasta,setHasta]=useState(hoy);const [motivo,setMotivo]=useState('');
 const [navOpen,setNavOpen]=useState(false);
 const [mes,setMes]=useState(()=>hoy().slice(0,7));
 useEffect(()=>{if(!selected)return;const cerrar=e=>{if(e.key==='Escape')setSelected(null)};document.addEventListener('keydown',cerrar);return()=>document.removeEventListener('keydown',cerrar)},[selected]);
 useEffect(()=>{
  if(!supabase)return;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((e)=>{if(e==='SIGNED_OUT'){setSession(null);setData(null);setSelected(null)}});
  return()=>subscription.unsubscribe();
 },[]);
 async function login(e){
  e.preventDefault();if(!supabase||loading)return;
  setError('');setLoading(true);
  try{
   const {data:a,error:err}=await supabase.auth.signInWithPassword({email:email.trim(),password});
   setPassword('');
   if(err||!a.session)throw Error('No pudimos iniciar sesión. Revisa el correo y la contraseña.');
   const d=await cargarDatos();setData(d);setSession(a.session);
  }catch(err){await supabase.auth.signOut();setError(err.message||'No pudimos conectar.');}
  finally{setLoading(false)}
 }
 async function salir(){
  if(DEMO){setData(structuredClone(ejemplo));setPage('inicio');setSelected(null);setToast('Vista previa reiniciada.');return}
  await supabase?.auth.signOut();setSession(null);setData(null);setSelected(null);setPassword('');
 }
 async function refresh(){
  if(DEMO)return;setLoading(true);setError('');
  try{setData(await cargarDatos());setToast('Panel actualizado.')}
  catch(e){setError(e.message);setData(null);setSession(null);await supabase.auth.signOut()}
  finally{setLoading(false)}
 }
 const cliente=p=>p.cliente_snapshot?.nombre||data?.clientes.find(c=>c.id===p.cliente_id)?.nombre||'Cliente sin nombre';
 const saldo=p=>data?.saldos.find(s=>s.pedido_id===p.id)||{pagado_cop:null,saldo_cop:null};
 const productos=p=>data?.productos.filter(x=>x.pedido_id===p.id)||[];
 const nombre=p=>{const prod=productos(p);return prod.length?prod.map(x=>x.estilo||x.linea).join(' · '):(p.estilo||'Creación personalizada')};
 const vista=useMemo(()=>data?.pedidos.filter(p=>page==='pagos'||page==='reportes'?(!p.eliminado_prueba||data.pagos.some(q=>q.pedido_id===p.id&&(Number(q.monto_confirmado_cop)>0||['creado','pendiente','en_disputa'].includes(q.estado)))):!p.eliminado_taller_en&&(page==='pedidos'&&filtro==='archivados'?!!p.archivado_en:!p.archivado_en)).filter(p=>responsable==='todos'||(responsable==='sin'?!p.responsable:p.responsable===responsable))||[],[data,responsable,page,filtro]);
 const filtrados=useMemo(()=>vista.filter(p=>(filtro==='archivados'||filtro==='todos'||(filtro==='vigentes'?p.estado!=='cancelada':p.estado===filtro))&&(!search||[p.referencia,data.clientes.find(c=>c.id===p.cliente_id)?.nombre,p.cliente_snapshot?.nombre].join(' ').toLowerCase().includes(search.toLowerCase())))||[],[vista,data,search,filtro]);
 function cambiar(p){seleccionImpresion(null);setNuevo(false);setPage(p);setNavOpen(false);setSearch('');setFiltro('vigentes');setToast('');setError('');}
 async function guardarPedido(solicitud,d){
   let id;
   if(DEMO){
     id=solicitud;
     const fecha=new Date().toISOString(),cid='c-'+id,ref='MIGA-'+id.replaceAll('-','').slice(0,8).toUpperCase();
     const subtotal=d.productos.reduce((n,p)=>n+p.precio*p.cantidad+p.accesorios*p.precio_accesorio,0),total=subtotal-d.descuento+d.envio;
     const pagado=d.pago?.monto||0;
     const pedido={id,referencia:ref,cliente_id:cid,origen:d.origen,responsable:d.responsable||null,actualizado_en:fecha,estado:'por_confirmar',plan_pago:d.plan_pago,por_cotizar:false,total_cop:total,subtotal_cop:subtotal,descuento_cop:d.descuento,costo_envio_cop:d.envio,creado_en:fecha,fecha_deseada:d.fecha,notas_taller:d.notas,direccion_entrega:{direccion:d.direccion,municipio:d.ciudad},cliente_snapshot:{nombre:d.nombre,email:d.email,celular:d.celular},saldo_habilitado:false,documento_envio:d.documento_envio||null};
     const prods=d.productos.map((p,i)=>({...p,id:id+'-'+i,pedido_id:id,precio_figura_cop:p.precio,sellado:p.figura_llavero?'Resina UV':p.sellado,base:p.figura_llavero?false:p.base}));
     const acc=d.productos.flatMap((p,i)=>p.accesorios>0?[{id:id+'-a'+i,producto_id:id+'-'+i,nombre:'Llavero personalizado',cantidad:p.accesorios,precio_unitario_cop:p.precio_accesorio}]:[]);
     if(d.pago&&data.pagos.some(p=>p.proveedor==='manual_externo'&&p.referencia_proveedor===d.pago.medio+':'+d.pago.referencia.trim()))throw Error('Esa referencia de pago ya se registró.');
     setData(prev=>({...prev,clientes:[{id:cid,nombre:d.nombre,email:d.email,celular:d.celular,creado_en:fecha},...prev.clientes],pedidos:[pedido,...prev.pedidos],productos:[...prods,...prev.productos],accesorios:[...acc,...prev.accesorios],saldos:[{pedido_id:id,referencia:ref,total_cop:total,pagado_cop:pagado,saldo_cop:total-pagado},...prev.saldos],pagos:d.pago?[{id:id+'-p',pedido_id:id,finalidad:pagado===total?'completo':'anticipo',proveedor:'manual_externo',medio_manual:d.pago.medio,referencia_proveedor:d.pago.medio+':'+d.pago.referencia.trim(),monto_cop:pagado,monto_confirmado_cop:pagado,estado:'aprobado',creado_en:fecha},...prev.pagos]:prev.pagos}));
   }else{
     const {data:oid,error}=await supabase.rpc('aja_admin_crear_pedido',{p_solicitud:solicitud,p_datos:d});
     if(error)throw Error(error.message);id=oid;
     setData(await cargarDatos());
   }
   setNuevo(false);setPage('pedidos');setFiltro('vigentes');if(responsable!=='todos')setResponsable(d.responsable||'todos');setSearch('');setSelected(id);setToast(DEMO?'Pedido de prueba creado. Puedes adjuntar las fotografías.':'Pedido guardado. Puedes adjuntar fotografías.');
 }
 async function gestionar(p,accion,param){
  setError('');setToast('');setLoading(true);
  try{
   if(DEMO){
    if(accion==='asignar')setData(d=>({...d,pedidos:d.pedidos.map(o=>o.id===p.id?{...o,responsable:param,actualizado_en:new Date().toISOString()}:o)}));
    if(accion==='descontar'){
     const pagado=Number(saldo(p).pagado_cop||0),nuevo=param.total;
     if(nuevo<pagado)throw Error('El nuevo total es menor que el dinero recibido.');
     if(p.estado!=='por_confirmar'&&nuevo>p.total_cop&&pagado<(p.plan_pago==='completo'?nuevo:Math.ceil(nuevo/2)))throw Error('El cambio dejaría incompleto el pago inicial.');
     setData(d=>({...d,pedidos:d.pedidos.map(o=>o.id===p.id?{...o,descuento_cop:param.descuento,total_cop:nuevo,estado:o.estado==='esperando_pago'&&nuevo===pagado?'embalaje':o.estado,saldo_habilitado:['embalaje','esperando_pago'].includes(o.estado)&&pagado<nuevo,actualizado_en:new Date().toISOString()}:o),saldos:d.saldos.map(s=>s.pedido_id===p.id?{...s,total_cop:nuevo,saldo_cop:nuevo-pagado}:s)}));
    }
    if(accion==='cancelar'){
     if(Number(saldo(p).pagado_cop||0)>0)throw Error('Hay dinero recibido. Primero concilia la devolución.');
     setData(d=>({...d,pedidos:d.pedidos.map(o=>o.id===p.id?{...o,estado:'cancelada',motivo_cancelacion:param,cancelado_en:new Date().toISOString(),actualizado_en:new Date().toISOString(),saldo_habilitado:false}:o),saldos:d.saldos.map(s=>s.pedido_id===p.id?{...s,saldo_cop:0}:s)}));
    }
   }else{
    const args={p_pedido:p.id,p_version:p.actualizado_en,...(accion==='asignar'?{p_responsable:param}:accion==='descontar'?{p_tipo:param.tipo,p_valor:param.valor,p_motivo:param.motivo}:{p_motivo:param})};
    const {error:err}=await supabase.rpc('aja_admin_'+accion,args);if(err)throw Error(err.message);
    setData(await cargarDatos());
   }
   if(accion==='cancelar')setSelected(null);
   setToast(accion==='asignar'?'Responsable actualizado.':accion==='descontar'?'Descuento actualizado. Revisa el nuevo saldo.':'Pedido cancelado. Puedes consultarlo usando el filtro Cancelado.');
  }finally{setLoading(false)}
 }
 async function registrarAbono(p,a){
  if(!a.verificado||a.monto<=0||a.monto>Number(saldo(p).saldo_cop)||a.referencia.trim().length<3)throw Error('Revisa el monto y la referencia de pago.');
  if(DEMO){
    const ref=a.medio+':'+a.referencia.trim();
    if(data.pagos.some(x=>x.proveedor==='manual_externo'&&x.referencia_proveedor===ref))throw Error('Esa referencia de pago ya se registró.');
    const pagado=Number(saldo(p).pagado_cop);
    setData(d=>({...d,pedidos:d.pedidos.map(o=>o.id===p.id&&o.estado==='esperando_pago'&&a.monto===saldo(p).saldo_cop?{...o,estado:'embalaje',saldo_habilitado:false}:o),saldos:d.saldos.map(s=>s.pedido_id===p.id?{...s,pagado_cop:s.pagado_cop+a.monto,saldo_cop:s.saldo_cop-a.monto}:s),pagos:[{id:crypto.randomUUID(),pedido_id:p.id,finalidad:pagado===0&&a.monto===p.total_cop?'completo':pagado<Math.ceil(p.total_cop/2)?'anticipo':'saldo',proveedor:'manual_externo',medio_manual:a.medio,referencia_proveedor:ref,monto_cop:a.monto,monto_confirmado_cop:a.monto,estado:'aprobado',creado_en:new Date().toISOString()},...d.pagos]}));
  }else{const {error}=await supabase.rpc('aja_admin_registrar_abono',{p_pedido:p.id,p_monto:a.monto,p_medio:a.medio,p_referencia:a.referencia,p_verificado:a.verificado});if(error)throw Error(error.message);setData(await cargarDatos())}
  setToast(DEMO?'Pago simulado registrado.':'Pago recibido registrado.');
 }
 async function fotoGuardada(foto){if(DEMO)setData(d=>({...d,media:[...d.media,foto]}));else setData(await cargarDatos())}
 async function avanzar(p){
   const siguiente=proximaEtapa(p,saldo(p));if(!siguiente||loading)return;
   setError('');
   if(!window.confirm('¿Avanzar '+p.referencia+' a «'+estados[siguiente]+'»?'))return;
   setLoading(true);
   try{
    if(DEMO){
      if(p.estado==='por_confirmar'&&saldo(p).pagado_cop<(p.plan_pago==='completo'?p.total_cop:Math.ceil(p.total_cop/2)))throw Error('Falta confirmar el pago inicial.');
      if(siguiente==='enviada'&&saldo(p).saldo_cop>0)throw Error('Confirma el saldo antes del envío.');
      setData(d=>({...d,pedidos:d.pedidos.map(o=>o.id===p.id?{...o,estado:siguiente,saldo_habilitado:['embalaje','esperando_pago'].includes(siguiente)?saldo(p).saldo_cop>0:siguiente==='enviada'?false:o.saldo_habilitado}:o)}));
    }else{
      const {error:err}=await supabase.rpc('aja_admin_avanzar',{p_pedido:p.id,p_desde:p.estado,p_hacia:siguiente});
      if(err)throw Error(err.message);setData(await cargarDatos());
    }
    setToast(DEMO?'Etapa simulada.':'Etapa actualizada.');
   }catch(err){setError(err.message||'No se pudo avanzar.')}finally{setLoading(false)}
 }
 async function bloquear(e){
   e.preventDefault();setError('');if(loading)return;
   if(hasta<desde){setError('La fecha final debe ser posterior o igual a la inicial.');return;}
   setLoading(true);
   try{
    if(DEMO)setData(d=>({...d,bloqueos:[...d.bloqueos,{id:crypto.randomUUID(),desde,hasta,motivo}]}));
    else{const {error:err}=await supabase.rpc('aja_admin_bloquear',{p_desde:desde,p_hasta:hasta,p_motivo:motivo});if(err)throw Error(err.message);setData(await cargarDatos());}
    setMotivo('');setToast(DEMO?'Bloqueo simulado.':'Bloqueo guardado en Supabase. La tienda aún no lo consulta.');
   }catch(err){setError(err.message)}finally{setLoading(false)}
 }
 async function quitar(b){
  if(!window.confirm('¿Quitar este bloqueo de fechas?'))return;
  setLoading(true);setError('');
  try{if(DEMO)setData(d=>({...d,bloqueos:d.bloqueos.filter(x=>x.id!==b.id)}));else{const {error:err}=await supabase.rpc('aja_admin_desbloquear',{p_id:b.id});if(err)throw Error(err.message);setData(await cargarDatos());}setToast('Bloqueo retirado.');}catch(err){setError(err.message)}finally{setLoading(false)}
 }
 if(!session||!data)return <div className="t-login">
    <div className="t-login-art"><img src={imagenUrl('galeria/parejita-azul-01.webp')} alt="Parejita artesanal"/><span>Pequeñas figuras,<br/><em>grandes historias.</em></span></div>
    <section className="t-login-box"><Logo/><p className="t-kicker">Tu espacio privado</p><h1>Bienvenida a<br/><em>Mi taller.</em></h1><p>Organiza cada pequeña historia.</p>
      {!supabase?<p className="t-alert">Falta configurar la conexión con Supabase.</p>:<form onSubmit={login}><label>Correo electrónico<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label><label>Contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="t-primary" disabled={loading}>{loading?'Conectando…':'Entrar a mi taller ↗'}</button></form>}
      {error&&<p className="t-alert" role="alert">{error}</p>}<a className="t-back" href="/">← Volver a la tienda</a>
    </section>
 </div>;
 const enTaller=vista.filter(p=>!['entregada','cancelada'].includes(p.estado));
 const listos=vista.filter(p=>['embalaje','esperando_pago'].includes(p.estado));
 const idsVisibles=new Set(vista.map(p=>p.id));
 const saldosVisibles=data.saldos.filter(s=>idsVisibles.has(s.pedido_id));
 const totalPagado=saldosVisibles.reduce((s,p)=>s+Number(p.pagado_cop||0),0);
 const pendientes=saldosVisibles.filter(s=>!data.pedidos.find(p=>p.id===s.pedido_id)?.eliminado_prueba).reduce((s,p)=>s+Number(p.saldo_cop||0),0);
 const pedido=data.pedidos.find(p=>p.id===selected);
 function TarjetaPedido({p,visual=false}){
  const foto=DEMO?(data.media.filter(m=>m.pedido_id===p.id&&m.categoria!=='comprobante').at(-1)?.url||(p.foto?imagenUrl(p.foto):null)):null;
  return <button key={p.id} type="button" className="t-order" onClick={()=>{setSelected(p.id);setError('');setToast('')}}>{foto?<img src={foto} alt="Fotografía de la creación" loading="lazy"/>:visual?<FotoMiniatura key={p.id} media={data.media.filter(m=>m.pedido_id===p.id&&m.categoria!=='comprobante').at(-1)}/>:null}<div className="t-order-content"><small>{p.referencia}</small><strong>{nombre(p)}</strong><span>{cliente(p)}</span><span className={'t-owner-chip t-owner-'+(p.responsable||'sin')}>{responsableNombre(p)}</span>{!visual&&<Estado e={p.estado}/>} {(!visual||p.estado==='esperando_pago'||p.estado==='embalaje')&&<div className="t-order-bottom"><span>{p.estado==='embalaje'&&saldo(p).saldo_cop!=null&&Number(saldo(p).saldo_cop)===0?'Listo para enviar':'Saldo'}</span><b>{saldo(p).saldo_cop===null?'Sin confirmar':dinero(saldo(p).saldo_cop)}</b></div>}</div></button>
 }
 const meses=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
 function moverMes(delta){const [y,m]=mes.split('-').map(Number);const f=new Date(y,m-1+delta,1);setMes(f.getFullYear()+'-'+String(f.getMonth()+1).padStart(2,'0'))}
 const [ano,month]=mes.split('-').map(Number);const nDias=new Date(ano,month,0).getDate(),offset=(new Date(ano,month-1,1).getDay()+6)%7;
 const csv=()=>descargarCSV((page==='pedidos'?filtrados:vista).map(p=>[p.referencia,estados[p.estado],cliente(p),canales[p.origen]||'Página web',responsableNombre(p),fecha(p.creado_en),p.total_cop,p.descuento_cop||0,saldo(p).pagado_cop,saldo(p).saldo_cop]));
 return <div className="t-app">
   <aside className={'t-side '+(navOpen?'abierto':'')}><Logo/><div className="t-side-sub">MI TALLER</div>
     <nav>{nav.map(([id,label,ico])=><button key={id} className={page===id?'activo':''} onClick={()=>cambiar(id)}><span aria-hidden="true">{ico}</span>{label}</button>)}</nav>
     <div className="t-side-foot"><a href="/" target="_blank" rel="noreferrer">Ver tienda ↗</a><button onClick={salir}>{DEMO?'Reiniciar demostración':'Cerrar sesión'}</button></div>
   </aside>
   <main className="t-main">
     {DEMO&&<div className="t-demo">Demostración interactiva · Datos ficticios · Sin cobros ni cambios reales</div>}
     <header className="t-header"><div><button className="t-mobile-menu" aria-label="Menú del taller" onClick={()=>setNavOpen(v=>!v)}>☰</button><span className="t-kicker">Tu espacio de creación</span><h1>{nav.find(n=>n[0]===page)?.[1]}</h1></div><div className="t-header-right"><span>{fecha(hoy())}</span>{!nuevo&&<button className="t-primary" onClick={()=>{setPage('pedidos');setNuevo(true);setSelected(null);setError('');setToast('')}}>+ Nuevo pedido</button>}{!DEMO&&<button className="t-outline" onClick={refresh} disabled={loading}>{loading?'Cargando…':'Actualizar'}</button>}</div></header>
     {error&&<p className="t-alert" role="alert">{error}</p>}{toast&&<p className="t-toast" role="status">{toast}</p>}
     {['inicio','pedidos','produccion','pagos','calendario','reportes'].includes(page)&&!nuevo&&<ResponsableFiltro value={responsable} onChange={setResponsable} pedidos={data.pedidos.filter(p=>['pagos','reportes'].includes(page)||!p.eliminado_taller_en)}/>}
     {page==='inicio'&&<>
        <section className="t-welcome"><div><span className="t-kicker">Cada mini, una historia</span><h2>Hola, bienvenida<br/><em>a tu taller.</em></h2><p>Las creaciones que esperan tus manos.</p><button className="t-primary" onClick={()=>cambiar('produccion')}>Ver producción ↗</button></div><img src={imagenUrl('galeria/parejita-rosa-01.webp')} alt="Figurita artesanal de una pareja"/></section>
        <section className="t-stats">{[['Minis en proceso',enTaller.length,'#dce5d2'],['En embalaje o espera de pago',listos.length,'#eedbd2'],['Pagos confirmados (sin archivo)',dinero(totalPagado),'#f4e7bc'],['Saldos pendientes',dinero(pendientes),'#e8ded3']].map(([label,v,color])=><article key={label} style={{background:color}}><span>{label}</span><strong>{v}</strong></article>)}</section>
        <div className="t-section-title"><h2>Creaciones recientes</h2><button className="t-text" onClick={()=>cambiar('pedidos')}>Ver todos ↗</button></div>
        {vista.some(p=>p.estado!=='cancelada')?<div className="t-order-grid">{vista.filter(p=>p.estado!=='cancelada').slice(0,4).map(p=>TarjetaPedido({p}))}</div>:<Vacio/>}
        <p className="t-note">Resumen de los pedidos consultados (hasta 500 activos, 80 cerrados y 100 archivados). Los pedidos archivados se consultan desde Pedidos.</p>
     </>}
     {page==='solicitudes'&&<SolicitudesWeb onRegistered={refresh}/>}
     {page==='pedidos'&&nuevo&&<NuevoPedido responsableInicial=""  zonas={data.zonas} onSave={guardarPedido} onCancel={()=>setNuevo(false)}/>}
     {page==='pedidos'&&!nuevo&&<>
       <div className="t-toolbar"><input aria-label="Buscar pedido o cliente" placeholder="Buscar referencia o cliente" value={search} onChange={e=>setSearch(e.target.value)}/><label>Estado<select value={filtro} onChange={e=>setFiltro(e.target.value)}><option value="vigentes">No cancelados</option><option value="todos">Todos los no archivados</option><option value="archivados">Archivados</option>{Object.entries(estados).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><button className="t-outline" onClick={csv}>Exportar CSV</button></div>
       {filtrados.length?<div className="t-order-grid">{filtrados.map(p=>TarjetaPedido({p}))}</div>:<Vacio titulo={search?'No hay coincidencias':'Todavía no hay pedidos'}/>}
     </>}
     {page==='produccion'&&<><div className="t-production-intro"><p>Las creaciones a la vista. Abre una fotografía para ver el pedido, adjuntar avances y cambiar la etapa.</p><button className="t-outline" onClick={()=>{cambiar('pedidos');setFiltro('por_confirmar')}}>Por confirmar · {vista.filter(p=>p.estado==='por_confirmar').length}</button></div><div className="t-board t-visual-board">{pasos.map(s=><section className={'t-lane t-lane-'+s} key={s}><div className="t-lane-title">{estados[s]} <span>{vista.filter(p=>p.estado===s).length}</span></div>{vista.filter(p=>p.estado===s).map(p=>TarjetaPedido({p,visual:true}))}{!vista.some(p=>p.estado===s)&&<span className="t-lane-empty">Sin creaciones</span>}</section>)}</div><p className="t-note">El paso de envío exige saldo cero: si pagaron todo, el pedido pasa de embalaje a enviado. Los entregados quedan en Pedidos y Reportes.</p></>}
     {page==='pagos'&&<><LanzamientoPagos pedidos={data.pedidos.filter(p=>!p.eliminado_taller_en)}/><ConfigBreb/><details className="t-panel"><summary>Herramientas de prueba (sin dinero real)</summary><CheckoutWebPrueba/></details><div className="t-grid2"><article className="t-stat"><span>Recibido · según pagos verificados</span><strong>{dinero(totalPagado)}</strong></article><article className="t-stat"><span>Saldo pendiente</span><strong>{dinero(pendientes)}</strong></article></div><p className="t-note">Incluye los pedidos archivados y los registros financieros conservados de pedidos eliminados. Los pagos del portal y los abonos externos verificados se registran en el mismo saldo. Consulta el historial completo en Sheets.</p><Tabla headers={['Pedido','Tipo','Medio','Importe','Estado']} rows={data.pagos.filter(p=>idsVisibles.has(p.pedido_id)).map(p=>[<button className="t-text" onClick={()=>setSelected(p.pedido_id)}>{data.pedidos.find(o=>o.id===p.pedido_id)?.referencia||'—'}{data.pedidos.find(o=>o.id===p.pedido_id)?.eliminado_taller_en&&<small> · Solo registro financiero</small>}</button>,p.finalidad,p.proveedor==='manual_externo'?'Registro manual · '+(medios[p.medio_manual]||'Externo'):p.proveedor==='bold_breb'?'Bold · Bre-B':'Mercado Pago',dinero(p.monto_cop),<span className={'t-badge '+(p.estado==='aprobado'?'t-lista':'t-por_confirmar')}>{p.estado}</span>])}/></>}
     {page==='calendario'&&!DEMO&&desde&&<Cupos key={desde} dia={desde} ir={d=>{setDesde(d);setHasta(d);setMes(d.slice(0,7))}} abrir={setSelected} pedidos={data.pedidos}/>}
     {page==='calendario'&&<div className="t-calendar-layout"><section className="t-panel"><div className="t-calendar-head"><button className="t-outline" aria-label="Mes anterior" onClick={()=>moverMes(-1)}>←</button><h2>{meses[month-1]} {ano}</h2><button className="t-outline" aria-label="Mes siguiente" onClick={()=>moverMes(1)}>→</button></div><div className="t-calendar-grid">{['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(d=><b key={d}>{d}</b>)}{Array.from({length:offset},(_,i)=><span key={'e'+i}/>)}{Array.from({length:nDias},(_,i)=>{const d=mes+'-'+String(i+1).padStart(2,'0'),blocked=data.bloqueos.some(b=>b.desde<=d&&b.hasta>=d),n=vista.filter(p=>p.estado!=='cancelada'&&(p.primera_fecha_posible||p.fecha_deseada)===d).length;return <button key={d} type="button" className={blocked?'t-blocked':d===hoy()?'t-today':''} onClick={()=>{setDesde(d);setHasta(d)}} aria-label={fecha(d)+(blocked?' bloqueado':'')}>{i+1}{n>0&&<small>{n} pedido{n!==1?'s':''}</small>}</button>})}</div><p className="t-note">Elige un día para ver los cupos de su semana. El mes muestra la preparación estimada o, si falta, la fecha solicitada. Los bloqueos afectan las nuevas reservas.</p></section><section className="t-panel"><h2>Bloquear fechas</h2><form className="t-form" onSubmit={bloquear}><label>Desde<input type="date" value={desde} onChange={e=>setDesde(e.target.value)} required/></label><label>Hasta<input type="date" value={hasta} onChange={e=>setHasta(e.target.value)} required/></label><label>Motivo (opcional)<input value={motivo} onChange={e=>setMotivo(e.target.value)} maxLength={200} placeholder="Vacaciones, producción…"/></label><button className="t-primary" disabled={loading}>Guardar bloqueo</button></form><h3>Fechas bloqueadas</h3>{!data.bloqueos.length?<p className="t-note">No hay fechas bloqueadas.</p>:data.bloqueos.map(b=><div className="t-block-row" key={b.id}><span>{fecha(b.desde)} – {fecha(b.hasta)}<small>{b.motivo}</small></span><button className="t-text" disabled={loading} onClick={()=>quitar(b)}>Quitar</button></div>)}</section></div>}
     {page==='clientes'&&<><p className="t-note">Clientes recientes (máximo 300). Los datos solamente son visibles para administradores autorizados.</p><Tabla headers={['Nombre','Correo','Celular','Registro']} rows={data.clientes.map(c=>[c.nombre,c.email||'—',c.celular||'—',fecha(c.creado_en)])}/></>}
     {page==='impresion'&&(DEMO?<p>Disponible en el taller privado.</p>:<Suspense fallback={<p>Cargando impresión…</p>}><Centro pedidos={data.pedidos.filter(p=>!p.eliminado_taller_en&&p.estado!=='cancelada')} cliente={cliente} productos={productos} abrir={setSelected} inicial={imprimirId}/></Suspense>)}
     {page==='precios'&&<>{!DEMO&&<Tasas/>}<div className="t-section-title"><h2>Tarifas de las creaciones</h2></div><p className="t-note">Estas versiones se instalaron en Supabase. La tienda publicada continúa usando su archivo de precios; habilitaremos la edición al conectar el cotizador seguro.</p><div className="t-grid2">{data.tarifas.map((t,i)=><section className="t-panel" key={t.vigente_desde}><span className="t-kicker">Desde {fecha(t.vigente_desde)}</span><h2>{new Date(t.vigente_desde)<=new Date()?'Tarifas registradas':'Próxima versión'}</h2>{Object.entries(t.valores).filter(([k,v])=>typeof v==='number'&&etiquetasPrecio[k]).map(([k,v])=><div className="t-block-row" key={k}><span>{etiquetasPrecio[k]}</span><b>{dinero(v)}</b></div>)}</section>)}</div><h2 className="t-space">Tarifas de envío</h2><Tabla headers={['Zona','Tarifa','Envío gratis desde']} rows={data.zonas.map(z=>[z.nombre,dinero(z.tarifa_cop),z.minimo_gratis_cop==null?'No aplica':z.minimo_gratis_cop===0?'Siempre':dinero(z.minimo_gratis_cop)])}/></>}
     {page==='reportes'&&<><LimpiezaPendiente/><section className="t-panel"><h2>Tu registro de pedidos</h2><p>Descarga los {vista.length} pedidos de la selección, incluidos hasta 100 archivados y 100 eliminados con registro financiero, con su total, saldo, estado y fecha. Puedes importar este CSV a Google Sheets.</p><button className="t-primary" onClick={csv}>Descargar registro CSV ↗</button><p className="t-note">Supabase conserva el registro de cambios y prepara cada evento para el archivo histórico en Sheets. El historial de asignaciones, descuentos y cancelaciones se prepara para Sheets. Los pedidos reales archivados conservan su contabilidad. Puedes eliminar cualquier pedido del taller desde su detalle.</p></section></>}
   </main>
   {pedido&&<div className="t-overlay" onClick={e=>{if(e.target===e.currentTarget)setSelected(null)}}><section className="t-detail" role="dialog" aria-modal="true" aria-label="Detalle del pedido"><button className="t-close" onClick={()=>setSelected(null)} aria-label="Cerrar detalle">×</button><span className="t-kicker">{pedido.referencia}</span><h2>{nombre(pedido)}</h2><Estado e={pedido.estado}/><p>{cliente(pedido)} · Solicitada {fecha(pedido.fecha_deseada)} · Preparación probable {fecha(pedido.primera_fecha_posible)} · {canales[pedido.origen]||'Página web'}</p>{pedido.notas_taller&&<p className="t-note">{pedido.notas_taller}</p>}{DEMO&&pedido.foto&&<img className="t-detail-photo" src={imagenUrl(pedido.foto)} alt="Figura de ejemplo"/>}
   <IdentificacionPedido key={'documento-'+pedido.id} pedido={pedido} cliente={data.clientes.find(c=>c.id===pedido.cliente_id)}/>
   <div className="t-details-totals"><div><span>{pedido.estado==='cancelada'?'Total histórico':'Total'}</span><b>{dinero(pedido.total_cop)}</b></div><div><span>Confirmado</span><b>{dinero(saldo(pedido).pagado_cop)}</b></div><div><span>Saldo pendiente</span><b>{dinero(saldo(pedido).saldo_cop)}</b></div></div>
   {!pedido.eliminado_taller_en&&<><CodigoSeguimiento key={'codigo-'+pedido.id} pedido={pedido}/><LimpiezaPedido key={'limpieza-'+pedido.id} pedido={pedido} pagos={data.pagos.filter(p=>p.pedido_id===pedido.id)} onChange={fotoGuardada} onClose={m=>{setSelected(null);setToast(m||'Archivo actualizado.')}}/><GestionPedido key={'gestion-'+pedido.id+'-'+pedido.actualizado_en} pedido={pedido} saldo={saldo(pedido)} pagos={data.pagos.filter(p=>p.pedido_id===pedido.id)} loading={loading} onAsignar={r=>gestionar(pedido,'asignar',r)} onDescuento={d=>gestionar(pedido,'descontar',d)} onCancelar={m=>gestionar(pedido,'cancelar',m)}/></>}{pedido.eliminado_taller_en&&<p className="t-note"><strong>Eliminado del taller.</strong> Registro conservado para conciliación financiera.</p>}
   {!DEMO&&<button type="button" className="t-primary" onClick={()=>{cambiar('impresion');seleccionImpresion(pedido.id);setSelected(null)}}>Preparar PDF y tarjetas fotográficas</button>}
   {!DEMO&&<Papeleria imprimir={imprimir} key={pedido.id} pedido={pedido.id} jwt={async()=> (await supabase.auth.getSession()).data.session?.access_token}/>}
   {productos(pedido).map(pr=><div className="t-producto" key={pr.id}><h3>{pr.estilo||pr.linea} × {pr.cantidad}</h3>{['personas','personalizada'].includes(pr.linea)&&<p className="t-estilo-art"><strong>{['cumbia','lulo','cocoa'].includes(pr.detalles?.estilo_artistico)?'Estilo confirmado:':'Estilo artístico:'}</strong> {({cumbia:'Cumbia',lulo:'Lulo',cocoa:'Cacao'})[pr.detalles?.estilo_artistico]||'Por elegir'}{pr.detalles?.estilo_confirmado_en&&<><br/><small>Confirmado el {new Date(pr.detalles.estilo_confirmado_en).toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'})}</small></>}</p>}<p>{pr.medida_cm?pr.medida_cm+' cm · ':''}{pr.sellado||'Acabado por definir'} · {pr.base?'Con base':'Sin base'}</p>{pr.figura_llavero&&<p>Figura convertida en llavero · {pr.herraje_figura} {pr.forma_figura}</p>}{pr.es_regalo&&<p>Regalo para {pr.regalo_para}: {pr.regalo_mensaje}</p>}{pr.detalles?.precio_figura_linea_cop!=null&&<p>Figuras: {dinero(pr.detalles.precio_figura_linea_cop)}{pr.detalles.precio_mascota_linea_cop>0?' · Mascotica: '+dinero(pr.detalles.precio_mascota_linea_cop):''}</p>}{pr.descripcion&&<p>{pr.descripcion}</p>}{data.accesorios.filter(x=>x.producto_id===pr.id).map(x=><p key={x.id}>Accesorio: {x.nombre||x.tipo} · {dinero(x.precio_unitario_cop)}{[x.cordon,x.cinta,x.letras,x.herraje,x.forma].filter(Boolean).length?' · '+[x.cordon,x.cinta,x.letras,x.herraje,x.forma].filter(Boolean).join(' · '):''}</p>)}</div>)}
   {!pedido.eliminado_taller_en&&<AbonoManual key={'abono-'+pedido.id} pedido={pedido} saldo={saldo(pedido).saldo_cop} onSave={a=>registrarAbono(pedido,a)}/>}<PagosReales key={'real-'+pedido.id} pedido={pedido} onChange={fotoGuardada}/>{!pedido.eliminado_taller_en&&<><PagosPrueba key={'mp-'+pedido.id+'-'+pedido.total_cop+'-'+pedido.estado} pedido={pedido}/><details className="t-panel" style={{margin:'16px 0'}}><summary>Prueba independiente anterior de Bre-B</summary><BrebPrueba key={'breb-'+pedido.id+'-'+pedido.total_cop+'-'+pedido.estado} pedido={pedido}/></details><FotosPedido key={'fotos-'+pedido.id} pedido={pedido} media={data.media} onChange={fotoGuardada}/></>}
   {error&&<p className="t-alert" role="alert">{error}</p>}{toast&&<p className="t-toast" role="status">{toast}</p>}
   {!pedido.eliminado_taller_en&&proximaEtapa(pedido,saldo(pedido))&&<button className="t-primary t-wide" disabled={loading} onClick={()=>avanzar(pedido)}>Avanzar a {estados[proximaEtapa(pedido,saldo(pedido))]} ↗</button>}
   </section></div>}
 </div>
}
export default App;
