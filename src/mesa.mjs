import {distribuir,nombrePieza,sobres} from './paquetes.mjs';
export const estiloPasos=`<style>:host{display:block;background:#faf6ed;padding:clamp(16px,4vw,32px);color:#343b30;margin:18px 0;text-align:left;font:16px/1.5 'DM Sans',Arial,sans-serif;border:1px solid #dfd9ca;border-radius:26px;overflow-wrap:anywhere}
*{box-sizing:border-box}header{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #dfd9ca;padding-bottom:15px;margin-bottom:21px;color:#733c43}
header b{font:700 34px/.95 Fraunces,Georgia,serif;display:grid;text-align:center}header b small{font:700 8px 'DM Sans',sans-serif;letter-spacing:.31em;margin-top:5px}
header span{font:italic 17px/1.2 Fraunces,Georgia,serif;text-align:right}header i{color:#733c43;font:30px Georgia}
h2{font:700 clamp(25px,4vw,34px)/1.09 Fraunces,Georgia,serif;letter-spacing:-.025em;color:#733c43;margin:0 0 16px}p{margin:12px 0 18px}
button,select,input,a{border:1px solid #d6cabb;color:#343b30;background:#fffdf6;padding:12px 16px;border-radius:13px;font:inherit;margin:5px 4px 5px 0;max-width:100%}
button,a{cursor:pointer;display:inline-block;text-decoration:none;border-radius:50px;color:#733c43;font-weight:700;font-size:15px}
#yes,#mem,button[type=submit],a,#print{background:#733c43;color:#fffdf6;border-color:#733c43}
button:hover,a:hover{box-shadow:0 0 0 3px #a9bba0}button:disabled{opacity:.65}label{display:block;margin:10px 0;font-size:14px;font-weight:700}input,select{font-weight:400;font-size:16px}
input:not([type=checkbox]),select{width:100%}input[type=checkbox]{accent-color:#733c43}
fieldset,article{min-width:0;border:0;background:#f3deda;border-radius:18px;margin:16px 0;padding:16px}
fieldset.pet,article{background:#e2e9d8}legend{background:#733c43;color:#fffdf6;font-weight:700;border-radius:24px;padding:4px 14px}
#person{background:#f3deda}#pet{background:#e2e9d8;color:#343b30}#back{border:0;background:none}
strong{color:#733c43}small{display:block;font-size:13px}article p{margin:5px 0 12px}p[role=alert]{color:#733c43}p:empty{display:none}label small{text-align:right;font-size:11px;color:#686d61;font-weight:400}[data-copy]{font-size:13px;padding:4px 11px;margin:0 0 14px}button[hidden]{display:none}details{margin-top:14px}summary{cursor:pointer;color:#733c43;font-weight:bold}section>svg{display:block;width:100%;height:auto;background:white;margin:10px 0}
</style>`;
import {pasos,etiqueta,unicos} from './nombres.mjs';
import {preparar,mensaje,resumen} from './integrantes.mjs';
import {normalizar,preguntas,compartidas} from './ficha.mjs';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function contacto(ref){
 const numero=String(ref??'').trim();
 if(!numero)return '';
 const msg=encodeURIComponent('¡Hola, Ajá! Mi pedido es el '+numero+'. Quisiera hablar con ustedes sobre mi pedido.');
 return '<article><strong>Pedido '+esc(numero)+'</strong><p>¿Quieres hablar con el taller?</p><a target="_blank" rel="noopener noreferrer" href="https://wa.me/573202651103?text='+msg+'">Escribir por WhatsApp ↗</a><small>Es opcional. Tú decides si envías el mensaje.</small></article>';
}
export function mesa(host,api,imprimir=null,referencia=''){
 const taller=typeof imprimir==='function';
 const root=host.shadowRoot||host.attachShadow({mode:'open'});
 const style=estiloPasos;
 let r,editable,active=true,loading=false,draft,plantilla,regresar,editarNombres,lineas=[];
 function view(html){root.innerHTML=style+'<header><b>ajá<small>STUDIO</small></b><span>Ministerio de las<br>Cosas Pequeñas</span><i aria-hidden="true">✿</i></header>'+html+'<p role="alert"></p>'}
 const q=s=>root.querySelector(s),btn=(s,f)=>{q('#'+s).onclick=f};
 async function run(op,ficha){
  if(loading||!active)return;loading=true;
  root.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{let data=await api({operacion:op,ficha,version:r?.version||0});if(!active)return;if(!op){lineas=data.integrantes||[];plantilla=preparar(lineas)}else{if(ficha?.paquetes&&!data.registro?.ficha?.paquetes)throw Error('Actualiza aja-seguimiento para guardar los destinatarios.');draft=null;}r=data.registro;editable=data.editable;home()}
  catch(e){q('[role=alert]').textContent=e.message;root.querySelectorAll('button').forEach(b=>b.disabled=false);if(!op){q('#retry').hidden=false;btn('retry',()=>run())}}
  finally{loading=false}
 }
 function home(){
  const d=r?.ficha;
  let html='';
  if(!d)html='<h2>¿Personalizamos tus tarjetas?</h2><p>'+(plantilla?'<strong>'+resumen(plantilla.miembros)+'</strong><br>':'')+'En la versión completa nos cuentas cómo es cada persona o peludito. En la corta basta con su nombre o apodo.'+(lineas.some(l=>l.regalo)?' Para las figuras que marcaste como regalo podrás completar la dedicatoria.':'')+' Puedes cambiar de versión antes de guardar.</p><p>Si prefieres continuar sin tarjetas, recibirás tu figura con su empaque y su guía de cuidado.</p>';
  else if(taller){
   const lista=(obj,qs)=>qs.map(([k,,,,l])=>'<div><strong>'+esc(l)+'</strong> · '+esc(obj[k]||'')+'</div>').join('');
   html='<h2>Datos de las tarjetas</h2>'+(d.omitir?'<p>Solo figura, empaque y guía.</p>':
   '<p>'+esc(d.grupo||'Registro')+(d.paquetes||[]).map((p,i)=>'<br>Paquete '+(i+1)+' · '+esc(nombrePieza(p,d))+' → '+esc(p.para)).join('')+'</p>'+lista(d,compartidas(d))+d.miembros.map((m,i)=>'<article><strong>'+esc(etiqueta(d.miembros,i))+(m.memoria?' · En su memoria':'')+'</strong>'+lista(m,preguntas(m,d.sorpresa||d.breve))+'</article>').join('')+'<p>Revisa la fecha y las medidas en el centro de impresión.</p>')+'<p>'+(r.impresa?'Impresión registrada.':'Pendiente de impresión.')+'</p>';
  }else{
   html='<h2>¡Listo! Gracias por elegir Ajá.</h2><p>'+(d.omitir?'Tu pedido irá con empaque y guía de cuidado, sin tarjetas personalizadas.':'Guardamos tus respuestas. Prepararemos tus tarjetas en el taller.')+'</p>'+contacto(referencia);
  }
  if(editable)html+='<div><button id="yes">'+(d&&!d.omitir?'Editar respuestas':'Sí, personalizar')+'</button>'+(d?.omitir?'':'<button id="no">'+(d?'Quitar personalización':'Continuar sin tarjetas')+'</button>')+'</div>';
  else if(!d||taller)html+='<p>La edición está cerrada.</p>';

  view(html);
  function iniciar(){
   if(!draft){
    draft=structuredClone(d?.miembros?d:plantilla||{miembros:[{tipo:'persona',memoria:false}],grupo:''});
    draft.miembros.forEach((m,i)=>{
     const orig=plantilla?.miembros[i];
     if(orig?.tipo===m.tipo&&orig.ref){
      m.ref=orig.ref;
      if(orig.regaloId)m.regaloId=orig.ref;
      else if(!taller||!d?.breve)delete m.regaloId;
     }
    });
    lineas.forEach((l,i)=>{
     if(!l.regalo)return;
     const n=i+1;
     for(const k of ['de','para','mensaje','ocasion'])draft[k+n]??=draft[k]||String(l[k]||'').replace(/[\r\n]+/g,' ').trim();
    });
    if(d?.sorpresa&&!lineas.some(l=>l.regalo)&&taller&&lineas.every(l=>l.regalo==null)){
     draft.miembros.forEach(m=>m.regaloId=1);
     for(const k of ['de','para','mensaje','ocasion'])draft[k+1]=d[k]||'';
    }
   }
   if(draft.sorpresa)draft.breve=true;
   delete draft.sorpresa;
   pasos(draft,root,view,home,(volver,editar)=>{regresar=volver;editarNombres=editar;modalidad()},!plantilla&&!r?.ficha?.miembros)
  }
  if(taller&&d)imprimir(root,d,r,editable,()=>run('imprimir'));
  if(q('#yes'))btn('yes',iniciar);
  if(q('#no'))btn('no',()=>{if(!d||confirm('¿Retirar los datos personalizados del pedido?'))run('guardar',{omitir:true})});
 }
 function modalidad(){
  const ms=draft.miembros;
  view('<h2>¿Cómo quieres personalizar las tarjetas?</h2><p>'+unicos(ms).map(i=>esc(etiqueta(ms,i))+(ms[i].memoria?' · En su memoria':'')).join('<br>')+'</p><button id="yes">Versión completa</button><small>Cuéntanos su historia y los detalles que le dan personalidad.</small><button id="short">Versión corta</button><small>Usaremos los nombres que ya escribiste.'+(ms.some(m=>m.regaloId)?' Completa los datos de los regalos.':'')+'</small><button id="back">Volver</button><button id="names">Editar nombres</button>');
  btn('yes',()=>{draft.breve=false;form()});btn('short',()=>{draft.breve=true;form()});btn('back',regresar);btn('names',editarNombres)
 }
 function form(){
  const ms=draft.miembros,p=ms.filter(m=>m.tipo==='persona').length;
  if(ms.length===1)ms[0].memoria=draft.homenaje;
  const opts=['Familia','Amistades','Grupo',...(p===2&&ms.length===2?['Pareja']:[])];
  if(!opts.includes(draft.grupo)||p<2)draft.grupo=p>=2?'Grupo':'';
  const field=(obj,[k,l,n,h])=>'<label>'+esc(l)+'<input required autocomplete="off" maxlength="'+n+'" placeholder="'+esc(h)+'" data-k="'+k+'" value="'+esc(obj[k]||'')+'"><small>'+((obj[k]||'').length)+' / '+n+'</small></label>'+
   (k==='apodo'?'<button type="button" data-copy>Usar el mismo nombre</button>':'');
  const ps=distribuir(lineas,draft);
  draft.paquetes=ps;
  const iguales=ps.length>1&&ps.every(a=>a.para===ps[0].para);
  let juntos=draft.juntos??iguales;
  const destinos='<article><strong>¿Para quién es cada paquete?</strong>'+
   (ps.length>1?'<label><input id="juntos" type="checkbox" '+(juntos?'checked':'')+'> Un solo destinatario</label>':'')+
   ps.map((a,i)=>'<label data-fila="'+i+'" '+(i&&juntos?'hidden style="display:none"':'')+'><span>'+(juntos?'Para todos los sobres':'Paquete '+(i+1)+' · '+esc(nombrePieza(a,draft)))+'</span><input data-para="'+i+'" required maxlength="40" placeholder="Nombre o apodo" value="'+esc(a.para)+'" '+(i&&juntos?'disabled':'')+'></label>').join('')+
   '<small id="cuenta"></small></article>';
  const info=compartidas(draft);
  const cambio=draft.breve?'Usar la versión completa':'No tengo todos los datos · usar versión corta';
  
  const refs=[...new Set(ms.map(m=>m.ref).filter(Boolean))];
  const regalos=taller&&draft.breve?(refs.length?refs:[1]).map(r=>'<label><input type="checkbox" data-regalo="'+r+'" '+(ms.some(m=>(m.ref||1)===r&&m.regaloId)?'checked':'')+'> Referencia '+r+' · Es un regalo</label>').join(''):'';

  const mixto=p>0&&p<ms.length;
  view('<form><button type="button" id="switch">'+cambio+'</button><button type="button" id="modes">Elegir versión</button><h2>'+(draft.breve?'Versión corta · ':'')+resumen(ms)+'</h2><p>Revisa los nombres antes de guardar. Cada figura conserva su identificación.</p>'+
   '<button type="button" id="names">Editar nombres o repeticiones</button><button type="button" id="memory">Cambiar a quién recordar</button>'+
   destinos+regalos+(taller?'<button type="button" id="wa">Copiar preguntas para WhatsApp</button><div id="copied" role="status"></div>':'')+
   ms.map((m,i)=>'<fieldset class="'+(m.tipo==='peludito'?'pet':'')+'"><legend>'+esc(etiqueta(ms,i))+(m.memoria?' · En su memoria':'')+'</legend>'+
   (m.mismo!=null?'<small>Otra figura de '+esc(ms[m.mismo].nombre)+'. Usaremos las mismas respuestas.</small>':preguntas(m,draft.breve).slice(1).map(spec=>field(m,spec)).join('')||'<small>Nombre confirmado</small>')+'</fieldset>').join('')+
   (info.length?'<article id="shared"><strong>'+(draft.breve?'Datos del regalo':mixto&&(p===1||draft.grupo==='Familia')?'Registro familiar':'Un solo registro para todos')+'</strong>'+
   (!draft.breve&&p>=2?'<label>Registro compartido <select required id="group">'+opts.map(g=>'<option '+(g===draft.grupo?'selected':'')+'>'+g+'</option>').join('')+'</select></label>':'')+
   (p<2||draft.grupo?info.filter(([k])=>!/^para[0-9]+$/.test(k)).map(spec=>field(draft,spec)).join(''):'')+'</article>':'')+
   '<div><button type="submit">'+(taller?'Guardar cambios':'Guardar y finalizar')+'</button><button type="button" id="switch2">'+cambio+'</button><button type="button" id="back">Volver</button></div></form>');
  function actualizar(){
   for(const a of ps)for(const i of a.ids){const r=ms[i]?.regaloId;if(r)draft['para'+r]=a.para}
   const n=sobres(ps,draft).length;
   q('#cuenta').textContent=ps.length+(ps.length===1?' paquete':' paquetes')+' · '+n+(n===1?' sobre':' sobres')
  }
  if(q('#juntos'))q('#juntos').onchange=e=>{
   draft.juntos=e.target.checked;
   if(draft.juntos){draft.individuales=ps.map(a=>a.para);ps.forEach(a=>a.para=ps[0].para)}
   else ps.forEach((a,i)=>{if(i)a.para=draft.individuales?.[i]??''});
   form()
  };
  root.querySelectorAll('[data-para]').forEach((b,i)=>b.oninput=()=>{
   b.setCustomValidity('');ps[i].para=b.value;if(juntos)ps.forEach(a=>a.para=b.value);actualizar()
  });
  actualizar();
  function bind(el,obj){
   el.querySelectorAll('[data-k]').forEach(e=>e.oninput=()=>{
    const k=e.dataset.k;
    obj[k]=e.value;
    e.nextElementSibling.textContent=e.value.length+' / '+e.maxLength;
    e.setCustomValidity('');
   })
  }
  root.querySelectorAll('fieldset').forEach((el,i)=>{
   bind(el,ms[i]);
   if(el.querySelector('[data-copy]'))el.querySelector('[data-copy]').onclick=()=>{
    const inp=el.querySelector('[data-k=apodo]');
    inp.value=ms[i].nombre||'';inp.oninput();inp.focus()
   };
  });
  if(q('#group'))q('#group').onchange=e=>{draft.grupo=e.target.value;form()};
  if(q('#shared'))bind(q('#shared'),draft);
  btn('back',modalidad);btn('modes',modalidad);btn('names',editarNombres);btn('memory',regresar);
  for(const b of ['switch','switch2'])btn(b,()=>{draft.breve=!draft.breve;form()});
  root.querySelectorAll('[data-regalo]').forEach(box=>box.onchange=()=>{
   const r=Number(box.dataset.regalo);
   for(const m of ms)if((m.ref||1)===r){if(box.checked)m.regaloId=r;else delete m.regaloId}
   form()
  });
  if(taller)btn('wa',async()=>{
   if(draft.homenaje&&!ms.some(m=>m.memoria)){q('#copied').textContent='Elige a quién recordar.';return}
   const out=q('#copied'),texto=mensaje(draft,etiqueta);
   try{await navigator.clipboard.writeText(texto);out.textContent='Preguntas copiadas. Pégalas en el chat de tu cliente.'}
   catch{const box=document.createElement('textarea');box.readOnly=true;box.value=texto;box.style.width='100%';out.replaceChildren(box);box.focus();box.select()}
  });
  q('form').onsubmit=e=>{
   e.preventDefault();
   for(const inp of root.querySelectorAll('input[data-k]:not([type=checkbox])')){
    const v=inp.value.trim();
    if(!v||inp.dataset.k==='personalidad'&&v.split(/[\s,;·]+/u).filter(x=>/\p{L}/u.test(x)).length!==3){
     inp.setCustomValidity(!v?'Escribe tu respuesta.':'Escribe tres palabras, por ejemplo alegre, fiel, curioso.');inp.reportValidity();return
    }
   }
   for(const inp of root.querySelectorAll('[data-para]:not(:disabled)'))if(!inp.value.trim()){inp.setCustomValidity('Escribe el destinatario del sobre.');inp.reportValidity();return}
   const d=normalizar(draft);
   if(!d){q('[role=alert]').textContent=ps.some(p=>!p.ids.length)?'Revisa los integrantes. Cada pieza necesita al menos uno.':draft.homenaje&&!ms.some(m=>m.memoria)?'Elige a quién recordar.':'Revisa los campos antes de guardar.';return}
   run('guardar',d)
  }
 }
 view('Consultando… <button id="retry" hidden>Reintentar</button>');run();return()=>{active=false};
}
