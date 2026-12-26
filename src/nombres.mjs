import {titulo,ajustarMixto} from './integrantes.mjs';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const unicos=ms=>ms.map((m,i)=>i).filter(i=>ms[i].mismo==null);
export function etiqueta(ms,i){
 i=ms[i].mismo??i;
 const m=ms[i],name=m.nombre?.trim();
 if(!name)return titulo(ms,i);
 const coincide=unicos(ms).some(k=>k!==i&&ms[k].tipo===m.tipo&&ms[k].nombre?.trim().toLowerCase()===name.toLowerCase());
 return name+' · '+(m.tipo==='persona'?'Personita':'Peludito')+(coincide?' · '+(m.ref?'Ref. '+m.ref+' · ':'')+'posición '+(i+1):'')
}
export function sincronizar(d){
 for(const m of d.miembros)if(m.mismo!=null)m.memoria=d.miembros[m.mismo].memoria;
 d.homenaje=d.miembros.some(m=>m.memoria)
}
export function vincular(ms,i,v){
 if(v===''){delete ms[i].mismo;return}
 const k=Number(v);
 if(k>=i||!ms[k]||ms[k].tipo!==ms[i].tipo||ms[k].mismo!=null)return;
 ms[i].mismo=k;
 for(const m of ms)if(m.mismo===i)m.mismo=k
}
export function pasos(d,root,view,volver,fin,editar=false){
 const q=s=>root.querySelector(s),all=s=>root.querySelectorAll(s);
 const click=(id,fn)=>q('#'+id).onclick=fn;
 const atras='<button type="button" id="back">Volver</button>';
 function mostrar(s){view(s);const h=q('h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true});if(h.getBoundingClientRect().top<0)h.scrollIntoView?.({block:'center'})}}
 function nombres(){
  const ms=d.miembros;
  const n=ms.filter(m=>m.tipo==='persona').length;
  const mix=editar?[1,2].filter(k=>n<=k&&ms.length-n<=1&&(n!==k||ms.length-n!==1)).map(k=>'<button type="button" data-mix="'+k+'">'+k+(k===1?' personita':' personitas')+' + 1 peludito</button>').join(''):'';
  mostrar('<h2>¿Quién aparece en cada figura?</h2><p>Escribe el nombre o apodo tal como quieres que aparezca en la tarjeta.'+(ms.length>1?' Si alguien se repite, elige su nombre para usar las mismas respuestas.':'')+'</p><form><button type="button" id="adjust">'+(editar?'Listo, continuar':'Corregir integrantes')+'</button>'+mix+
   ms.map((m,i)=>{
    const pet=m.tipo==='peludito';
    const opts=unicos(ms).filter(k=>k<i&&ms[k].tipo===m.tipo);
    return '<fieldset class="'+(pet?'pet':'')+'"><legend>'+titulo(ms,i)+(m.ref?' · Ref. '+m.ref:'')+'</legend>'+
    (editar?'<select aria-label="Tipo de integrante" data-tipo><option value="persona">Persona</option><option value="peludito" '+(pet?'selected':'')+'>Peludito</option></select>':'')+
    (opts.length?'<label>'+(pet?'¿Es el mismo peludito?':'¿Es la misma persona?')+'<select data-igual><option value="">No, es alguien diferente</option>'+opts.map(k=>'<option value="'+k+'" '+(m.mismo===k?'selected':'')+'>'+esc(etiqueta(ms,k))+'</option>').join('')+'</select></label>':'')+
    (m.mismo==null?'<label>Nombre o apodo<input required data-k="nombre" maxlength="20" value="'+esc(m.nombre)+'" placeholder="'+(pet?'Luna':'Santi')+'"></label>':'<small>Usaremos sus respuestas en ambas figuras.</small>')+
    (editar&&ms.length>1?'<button type="button" data-remove>Quitar integrante</button>':'')+'</fieldset>'
   }).join('')+(editar?'<button type="button" id="person">+ Persona</button><button type="button" id="pet">+ Peludito</button>':'')+'<div><button type="submit">Continuar</button>'+atras+'</div></form>');
  click('back',volver);click('adjust',()=>{editar=!editar;nombres()});
  all('[data-mix]').forEach(b=>b.onclick=()=>{const refs=ms.map(m=>ms[m.mismo]);if(ajustarMixto(d,+b.dataset.mix)){ms.forEach((m,i)=>{if(refs[i])m.mismo=d.miembros.indexOf(refs[i])});editar=false;nombres()}});
  if(editar)for(const id of ['person','pet'])click(id,()=>{if(ms.length>=60){q('[role=alert]').textContent='Máximo 60 integrantes.';return}ms.push({tipo:id==='pet'?'peludito':'persona',memoria:false});nombres()});
  all('fieldset').forEach((el,i)=>{
   const get=s=>el.querySelector(s),inp=get('input'),sel=get('[data-igual]');
   if(inp)inp.oninput=()=>{inp.setCustomValidity('');ms[i].nombre=inp.value;all('[data-igual] option').forEach(o=>{if(o.value)o.textContent=etiqueta(ms,+o.value)})};
   if(sel)sel.onchange=()=>{vincular(ms,i,sel.value);nombres()};
   if(editar)get('[data-tipo]').onchange=e=>{
    const m=ms[i];if(m.tipo===e.target.value)return;
    for(const a of ms)if(a.mismo===i)delete a.mismo;
    ms[i]={tipo:e.target.value,nombre:m.nombre,memoria:false,ref:m.ref,regaloId:m.regaloId};nombres()
   };
   if(editar&&ms.length>1)get('[data-remove]').onclick=()=>{ms.splice(i,1);for(const m of ms){if(m.mismo===i)delete m.mismo;else if(m.mismo>i)m.mismo--}nombres()}
  });
  q('form').onsubmit=e=>{e.preventDefault();for(const input of all('input'))if(!input.value.trim()){input.setCustomValidity('Escribe un nombre o apodo.');input.reportValidity();return}
   for(const i of unicos(ms))ms[i].nombre=ms[i].nombre.trim();
   editar=false;memoria()
  }
 }
 function memoria(){
  const ms=d.miembros,ids=unicos(ms);
  mostrar('<h2>¿Quieres que las tarjetas sean en memoria de alguien que falleció?</h2><p>'+ids.map(i=>esc(etiqueta(ms,i))).join(' • ')+'</p><button id="mem">Sí, en su memoria</button><button id="normal">No, continuar</button>'+atras);
  click('back',nombres);
  click('normal',()=>{ms.forEach(m=>m.memoria=false);sincronizar(d);fin(memoria,nombres)});
  click('mem',()=>{if(ids.length>1)return elegir();ms[ids[0]].memoria=true;sincronizar(d);fin(memoria,nombres)})
 }
 function elegir(){
  const ms=d.miembros,ids=unicos(ms);
  mostrar('<h2>¿A quiénes quieres recordar?</h2><p>Marca uno o varios nombres.</p><article>'+ids.map(i=>'<label><input data-recuerdo="'+i+'" type="checkbox" '+(ms[i].memoria?'checked':'')+'> '+esc(etiqueta(ms,i))+'</label>').join('')+'<label><input type="checkbox" id="todos"> Todos</label></article><button id="yes">Continuar</button>'+atras);
  const estado=()=>{q('#todos').checked=ids.every(i=>ms[i].memoria);q('#todos').indeterminate=!q('#todos').checked&&ids.some(i=>ms[i].memoria);q('[role=alert]').textContent=''};
  estado();all('[data-recuerdo]').forEach(b=>b.onchange=()=>{ms[+b.dataset.recuerdo].memoria=b.checked;estado()});
  q('#todos').onchange=e=>{all('[data-recuerdo]').forEach(b=>{b.checked=e.target.checked;ms[+b.dataset.recuerdo].memoria=b.checked});estado()};
  click('back',memoria);click('yes',()=>{sincronizar(d);if(!d.homenaje){q('[role=alert]').textContent='Selecciona al menos un nombre o vuelve para continuar sin marcar a nadie.';return}fin(elegir,nombres)})
 }
 nombres()
}
