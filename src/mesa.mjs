import {preparar,titulo,mensaje,resumen,ajustarMixto} from './integrantes.mjs';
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
 const style=`<style>:host{display:block;background:#faf6ed;padding:clamp(16px,4vw,32px);color:#343b30;margin:18px 0;text-align:left;font:16px/1.5 'DM Sans',Arial,sans-serif;border:1px solid #dfd9ca;border-radius:26px;overflow-wrap:anywhere}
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
 let r,editable,active=true,loading=false,draft,plantilla,ajustar=false,lineas=[];
 function view(html){root.innerHTML=style+'<header><b>ajá<small>STUDIO</small></b><span>Ministerio de las<br>Cosas Pequeñas</span><i aria-hidden="true">✿</i></header>'+html+'<p role="alert"></p>'}
 const q=s=>root.querySelector(s),btn=(s,f)=>{q('#'+s).onclick=f};
 async function run(op,ficha){
  if(loading||!active)return;loading=true;
  root.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{let data=await api({operacion:op,ficha,version:r?.version||0});if(!active)return;if(!op){lineas=data.integrantes||[];plantilla=preparar(lineas)}else draft=null;r=data.registro;editable=data.editable;home()}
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
   '<p>'+esc(d.grupo||'Registro')+'</p>'+lista(d,compartidas(d))+d.miembros.map((m,i)=>'<article><strong>'+esc(titulo(d.miembros,i))+(m.memoria?' · En su memoria':'')+'</strong>'+lista(m,preguntas(m,d.sorpresa||d.breve))+'</article>').join('')+'<p>Revisa la fecha y las medidas en el centro de impresión.</p>')+'<p>'+(r.impresa?'Impresión registrada.':'Pendiente de impresión.')+'</p>';
  }else{
   html='<h2>¡Listo! Gracias por elegir Ajá.</h2><p>'+(d.omitir?'Tu pedido irá con empaque y guía de cuidado, sin tarjetas personalizadas.':'Guardamos tus respuestas. Prepararemos tus tarjetas en el taller.')+'</p>'+contacto(referencia);
  }
  if(editable)html+='<div><button id="yes">'+(d&&!d.omitir?'Editar respuestas':'Sí, personalizar')+'</button>'+(d?.omitir?'':'<button id="no">'+(d?'Quitar personalización':'Continuar sin tarjetas')+'</button>')+'</div>';
  else if(!d||taller)html+='<p>La edición está cerrada.</p>';
  if(editable)html+='<button id="short">Versión corta</button>';
  view(html);
  function iniciar(breve){
   ajustar=false;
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
   draft.breve=breve;delete draft.sorpresa;ask()
  }
  if(q('#short'))btn('short',()=>iniciar(true));
  if(taller&&d)imprimir(root,d,r,editable,()=>run('imprimir'));
  if(q('#yes')){q('#yes').textContent='Versión completa';btn('yes',()=>iniciar(false))}
  if(q('#no'))btn('no',()=>{if(!d||confirm('¿Retirar los datos personalizados del pedido?'))run('guardar',{omitir:true})});
 }
 function ask(){
  view('<p>¿Es un homenaje en memoria de una persona o un peludito que falleció?</p><button id="mem">Sí, es un homenaje</button><button id="normal">No, continuar</button><button id="back">Volver</button>');
  btn('back',home);for(const key of ['mem','normal'])btn(key,()=>{draft.homenaje=key==='mem';if(!draft.homenaje)draft.miembros.forEach(m=>m.memoria=false);
    ajustar=!plantilla&&!r?.ficha?.miembros;form()})
 }
 function form(){
  const ms=draft.miembros,p=ms.filter(m=>m.tipo==='persona').length;
  if(ms.length===1)ms[0].memoria=draft.homenaje;
  const opts=['Familia','Amistades','Grupo',...(p===2&&ms.length===2?['Pareja']:[])];
  if(!opts.includes(draft.grupo)||p<2)draft.grupo=p>=2?'Grupo':'';
  const field=(obj,[k,l,n,h])=>'<label>'+esc(l)+'<input required autocomplete="off" maxlength="'+n+'" placeholder="'+esc(h)+'" data-k="'+k+'" value="'+esc(obj[k]||'')+'"><small>'+((obj[k]||'').length)+' / '+n+'</small></label>'+
   (k==='apodo'?'<button type="button" data-copy>Usar el mismo nombre</button>':'');
  for(const [i,m] of ms.entries())if(m.mismo!=null){
   const src=ms[m.mismo];
   if(!src||src.tipo!==m.tipo||m.mismo>=i||src.mismo!=null)delete m.mismo;
  }
  function repetir(m,i){
   const opciones=ms.slice(0,i).flatMap((a,k)=>a.tipo!==m.tipo||a.mismo!=null?[]:['<option value="'+k+'" '+(m.mismo===k?'selected':'')+'>'+esc(titulo(ms,k)+(a.nombre?' · '+a.nombre:''))+'</option>']);
   if(!opciones.length)return '';
   return '<label>'+(m.tipo==='persona'?'¿Es la misma persona?':'¿Es el mismo peludito?')+'<select data-igual><option value="">No, llenar por separado</option>'+opciones.join('')+'</select></label>'
  }
  const info=compartidas(draft);
  const cambio=draft.breve?'Usar la versión completa':'No tengo todos los datos · usar versión corta';
  
  const refs=[...new Set(ms.map(m=>m.ref).filter(Boolean))];
  const regalos=taller&&draft.breve?(refs.length?refs:[1]).map(r=>'<label><input type="checkbox" data-regalo="'+r+'" '+(ms.some(m=>(m.ref||1)===r&&m.regaloId)?'checked':'')+'> Referencia '+r+' · Es un regalo</label>').join(''):'';

  const mixto=p>0&&p<ms.length;
  const opcionesMixtas=[1,2].filter(n=>p<=n&&ms.length-p<=1&&(p!==n||ms.length-p!==1));
  const cambios=ajustar?opcionesMixtas.map(n=>'<button type="button" data-mix="'+n+'">'+n+(n===1?' personita':' personitas')+' + 1 peludito</button>').join(''):'';

  view('<form><button type="button" id="switch">'+cambio+'</button><button type="button" id="modes">Volver a las opciones</button><h2>'+(draft.breve?'Versión corta · ':'')+resumen(ms)+'</h2><p>'+(ms.length>1?'Un registro compartido y '+ms.length+' identificaciones.':'Un registro y una identificación.')+' Todos los campos de esta versión son obligatorios.</p>'+
   '<button type="button" id="adjust">'+(ajustar?'Listo, continuar':'Corregir integrantes')+'</button>'+
   regalos+cambios+ (taller?'<button type="button" id="wa">Copiar preguntas para WhatsApp</button><div id="copied" role="status"></div>':'')+
   (draft.homenaje&&ms.length>1?'<p>Marca «En su memoria» solo para quienes quieras homenajear.</p>':'')+
   ms.map((m,i)=>'<fieldset class="'+(m.tipo==='peludito'?'pet':'')+'"><legend>'+titulo(ms,i)+(m.ref?' · Ref. '+m.ref:'')+'</legend>'+repetir(m,i)+(m.mismo!=null?'<small>Usaremos las respuestas de '+esc(titulo(ms,m.mismo))+'. Si las cambias, se actualizarán aquí también.</small>':'')+(ajustar?'<select aria-label="Tipo de integrante" data-k="tipo"><option value="persona">Persona</option><option value="peludito" '+(m.tipo==='peludito'?'selected':'')+'>Peludito</option></select>':'')+
   (m.mismo==null&&draft.homenaje&&ms.length>1?'<label><input type="checkbox" data-k="memoria" '+(m.memoria?'checked':'')+'> En su memoria</label>':'')+
   (m.mismo!=null?[]:preguntas(m,draft.breve)).map(spec=>field(m,spec)).join('')+
   (ajustar&&ms.length>1?'<button type="button" data-remove>Quitar integrante</button>':'')+'</fieldset>').join('')+
   (ajustar?'<button type="button" id="person">+ Persona</button><button type="button" id="pet">+ Peludito</button>':'')+
   (info.length?'<article id="shared"><strong>'+(draft.breve?'Datos del regalo':mixto&&(p===1||draft.grupo==='Familia')?'Registro familiar':'Un solo registro para todos')+'</strong>'+
   (!draft.breve&&p>=2?'<label>Registro compartido <select required id="group">'+opts.map(g=>'<option '+(g===draft.grupo?'selected':'')+'>'+g+'</option>').join('')+'</select></label>':'')+
   (p<2||draft.grupo?info.map(spec=>field(draft,spec)).join(''):'')+'</article>':'')+
   '<div><button type="submit">'+(taller?'Guardar cambios':'Guardar y finalizar')+'</button><button type="button" id="switch2">'+cambio+'</button><button type="button" id="back">Volver al homenaje</button></div></form>');
  function bind(el,obj){
   el.querySelectorAll('[data-k]').forEach(e=>e.oninput=()=>{
    const k=e.dataset.k;
    if(k==='tipo'||k==='memoria'){
     const old=questionsKeys(obj);if(k==='tipo')delete obj.mismo;
     obj[k]=k==='memoria'?e.checked:e.value;
     for(const key of old)if(!questionsKeys(obj).includes(key)||['oficio','rasgo'].includes(key)&&k==='tipo')delete obj[key];
     form();return;
    }
    obj[k]=e.value;
    e.nextElementSibling.textContent=e.value.length+' / '+e.maxLength;
    e.setCustomValidity('');
   })
  }
  function questionsKeys(m){return (m.mismo!=null?[]:preguntas(m,draft.breve)).map(q=>q[0])}
  root.querySelectorAll('fieldset').forEach((el,i)=>{
   bind(el,ms[i]);
   const sel=el.querySelector('[data-igual]');
   if(sel)sel.onfocus=()=>{for(const opt of sel.options)if(opt.value!==''){const n=Number(opt.value);opt.textContent=titulo(ms,n)+(ms[n].nombre?' · '+ms[n].nombre:'')}};
   if(sel)sel.onchange=()=>{
    if(sel.value==='')delete ms[i].mismo;
    else{
     ms[i].mismo=Number(sel.value);
     for(const m of ms)if(m.mismo===i)m.mismo=ms[i].mismo;
    }
    form()
   };
   if(el.querySelector('[data-copy]'))el.querySelector('[data-copy]').onclick=()=>{
    const inp=el.querySelector('[data-k=apodo]');
    inp.value=ms[i].nombre||'';inp.oninput();inp.focus()
   };
   if(ajustar&&ms.length>1)el.querySelector('[data-remove]').onclick=()=>{ms.splice(i,1);for(const m of ms){if(m.mismo===i)delete m.mismo;else if(m.mismo>i)m.mismo--}form()}
  });
  if(q('#group'))q('#group').onchange=e=>{draft.grupo=e.target.value;form()};
  if(q('#shared'))bind(q('#shared'),draft);
  btn('back',ask);btn('modes',home);
  for(const b of ['switch','switch2'])btn(b,()=>{draft.breve=!draft.breve;form()});
  root.querySelectorAll('[data-regalo]').forEach(box=>box.onchange=()=>{
   const r=Number(box.dataset.regalo);
   for(const m of ms)if((m.ref||1)===r){if(box.checked)m.regaloId=r;else delete m.regaloId}
   form()
  });
  root.querySelectorAll('[data-mix]').forEach(el=>el.onclick=()=>{
   if(ajustarMixto(draft,Number(el.dataset.mix))){ajustar=false;form()}
  });
  btn('adjust',()=>{ajustar=!ajustar;form()});
  if(taller)btn('wa',async()=>{
   if(draft.homenaje&&!ms.some(m=>m.memoria)){q('#copied').textContent='Marca primero a quién está dedicado el homenaje.';return}
   const out=q('#copied'),texto=mensaje(draft);
   try{await navigator.clipboard.writeText(texto);out.textContent='Preguntas copiadas. Pégalas en el chat de tu cliente.'}
   catch{const box=document.createElement('textarea');box.readOnly=true;box.value=texto;box.style.width='100%';out.replaceChildren(box);box.focus();box.select()}
  });
  if(ajustar)for(const k of ['person','pet'])btn(k,()=>{if(ms.length>=60){q('[role=alert]').textContent='Máximo 60 integrantes por registro.';return;}ms.push({tipo:k==='pet'?'peludito':'persona',memoria:false});form();root.querySelectorAll('fieldset')[ms.length-1].querySelector('input[data-k=nombre]').focus()});
  q('form').onsubmit=e=>{
   e.preventDefault();
   for(const inp of root.querySelectorAll('input[data-k]:not([type=checkbox])')){
    const v=inp.value.trim();
    if(!v||inp.dataset.k==='personalidad'&&v.split(/[\s,;·]+/u).filter(x=>/\p{L}/u.test(x)).length!==3){
     inp.setCustomValidity(!v?'Escribe tu respuesta.':'Escribe tres palabras, por ejemplo alegre, fiel, curioso.');inp.reportValidity();return
    }
   }
   const d=normalizar(draft);
   if(!d){q('[role=alert]').textContent=draft.homenaje&&!ms.some(m=>m.memoria)?'Marca a quién está dedicado el homenaje.':'Revisa los campos antes de guardar.';return}
   run('guardar',d)
  }
 }
 view('Consultando… <button id="retry" hidden>Reintentar</button>');run();return()=>{active=false};
}
