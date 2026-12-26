export function preguntas(m,regalo=false){
 if(regalo)return [['nombre','Figura de (nombre o apodo)',20,m.tipo==='persona'?'Santi':'Bruno','Figura de']];
 const pet=m.tipo==='peludito',h=m.memoria;
 const qs=[
 ['nombre',pet?'Nombre del peludito':'Nombre de la persona',20,pet?'Mila':'Ana','Nombre'],
 ['apodo',h?'¿Cómo le decías de cariño?':'¿Cómo le dicen de cariño?',20,pet?'Mili':'Ani','Apodo'],
 ['personalidad',h?'¿Cómo era? Usa tres palabras.':'¿Cómo es? Usa tres palabras.',36,pet?'Curiosa, fiel, dormilona':'Alegre, tenaz, creativa','Personalidad en tres palabras'],
 ['oficio',pet?(h?'¿Qué trabajo le habrías dado?':'Si tuviera trabajo, ¿cuál sería?'):(h?'¿Qué talento tenía?':'¿Cuál es su talento o superpoder?'),31,pet?'Vigilante de ventanas':'Hacer café sin medir',''+(pet?'Oficio del peludito':'Talento o superpoder')],
 ['rasgo',pet?(h?'¿Qué mancha, gesto o maña recuerdas?':'¿Qué mancha, gesto o maña lo delata?'):(h?'¿Qué gesto o detalle recuerdas?':'¿Qué gesto o detalle lo hace inconfundible?'),32,pet?'Una orejita doblada':'Su sonrisa de medio lado',pet?'Manchita, gesto o maña':'Rasgo inconfundible']
 ];
 if(h)qs.push(['lugar','¿Cuál era su lugar favorito?',27,'El balcón al sol','Lugar favorito'],['gusto','¿Qué le encantaba hacer?',30,pet?'Dormir sobre mis zapatos':'Bailar salsa','Lo que más le gustaba'],['dedicatoria','Unas palabras para su tarjeta',34,'Siempre en mi corazón','Palabras para ti']);
 else if(pet)qs.push(['humano','¿Quién es su humano favorito?',22,'Ana y Luis','Humano favorito']);
 else qs.push(['gusto','¿Cuál es su plan favorito?',30,'Tomar café los domingos','Plan favorito']);
 return qs;
}
export function compartidas(d){
 if(!d.breve&&!d.sorpresa&&d.paquetes?.length&&d.paquetes.every((p)=>p.ids.length===1))return [];

 if(d.breve===true){
  const lista=[];
  const vistos=new Set();
  for(const m of d.miembros){
   if(!m.regaloId||vistos.has(m.regaloId))continue;
   vistos.add(m.regaloId);
   const r=String(m.regaloId),a='Referencia '+r+' · ';
   lista.push(['de'+r,a+'¿De parte de quién?',24,'Ana','De parte de'],['para'+r,a+'¿Para quién?',40,'Vale','Para']);
   if(!d.homenaje)lista.push(['ocasion'+r,a+'¿Qué ocasión celebramos?',30,'Cumpleaños','Ocasión']);
   lista.push(['mensaje'+r,a+'Dedicatoria',60,'Un pedacito de casa.','Dedicatoria']);
  }
  return lista;
 }
 if(d.miembros.filter((m)=>m.mismo==null).length<2&&!d.sorpresa)return [];

 if(d.sorpresa===true){
  const regalo=[['de','¿De parte de quién va el regalo?',24,'Laura','De parte de'],['para','¿Para quién es?',24,'Valentina','Para']];
  if(!d.homenaje)regalo.push(['ocasion','¿Qué ocasión celebramos?',30,'Cumpleaños','Ocasión']);
  regalo.push(['mensaje','Una dedicatoria cortica',60,'Para que lleves contigo un pedacito de casa.','Dedicatoria']);
  return regalo;
 }
 const p=d.miembros.filter(m=>m.tipo==='persona').length;
 if(d.miembros.length<2)return [];
 const h=d.homenaje;
 if(d.grupo==='Pareja')return [
 ['desde','¿Cuándo empezó su historia?',18,'Marzo de 2021','Desde'],
 ['lugarComun','¿Dónde se conocieron?',27,'En la universidad','Donde empezó todo'],
 ['cancion','Una canción que los una',32,'La tierra del olvido','Nuestra canción'],
 ['plan',h?'¿Qué disfrutaban hacer juntos?':'¿Cuál es su plan favorito juntos?',33,'Helado en el parque','Nuestro plan']];
 if(p>0&&p<d.miembros.length&&(p===1||d.grupo==='Familia')){
  const familia=[];
  if(p>1)familia.push(['apellido','Apellido o apellidos de la familia',30,'Gómez Ríos','Apellidos de la familia']);
  familia.push(['lugarComun',h?'¿Dónde les gustaba estar juntos?':'¿Cuál es su rincón favorito juntos?',30,'El sofá junto a la ventana','Nuestro rincón'],
   ['plan',h?'¿Qué disfrutaban hacer juntos?':'¿Qué les encanta hacer juntos?',33,'Pasear por el parque','Nuestro plan']);
  return familia;
 }
 const qs=[];
 if(d.grupo==='Familia')qs.push(['apellido','Apellido o apellidos de la familia',30,'Gómez Ríos','Apellidos de la familia']);
 qs.push(['lugarComun',h?'¿Qué lugar compartían?':'Un lugar especial para ustedes',30,p?'La finca de la abuela':'El sofá','Nuestro lugar'],
 ['plan',h?'¿Qué les gustaba hacer juntos?':d.grupo==='Amistades'?'¿Qué plan disfrutan juntos?':'¿Qué acostumbran hacer juntos?',33,p?'Desayunar los domingos':'Tomar el sol juntos','Nuestra costumbre']);
 return qs;
}
const texto=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\u0000-\u001f]/.test(s)?s.trim():null;
function respuestas(obj,qs){
 const out={};
 for(const [k,,n] of qs){
  const val=texto(obj[k],n);
  if(!val)return null;
  if(k==='personalidad'&&val.split(/[\s,;·]+/u).filter(x=>/\p{L}/u.test(x)).length!==3)return null;
  out[k]=val;
 }
 return out;
}
export function normalizar(d){
 if(d?.omitir===true)return {omitir:true};
 if(typeof d?.homenaje!=='boolean'||!Array.isArray(d.miembros)||!d.miembros.length||d.miembros.length>60)return null;
 const miembros=[];
 for(const m of d.miembros){
  if(!['persona','peludito'].includes(m?.tipo)||typeof m.memoria!=='boolean')return null;
  const regalo=d.breve===true&&Number.isInteger(m.regaloId)&&m.regaloId>0&&m.regaloId<=100?{regaloId:m.regaloId}:{};
  if(m.mismo!=null){
   const origen=miembros[m.mismo];
   if(!Number.isInteger(m.mismo)||!origen||origen.tipo!==m.tipo||origen.mismo!=null)return null;
   const {regaloId:anterior,...base}=origen;
   miembros.push({...base,...regalo,mismo:m.mismo});continue
  }
  const values=respuestas(m,preguntas(m,d.sorpresa===true||d.breve===true));
  if(!values)return null;
  miembros.push({tipo:m.tipo,memoria:m.memoria,...regalo,...values});
 }
 if(d.homenaje!==miembros.some(m=>m.memoria))return null;
 const p=miembros.filter(m=>m.tipo==='persona').length;
 const grupo=p<2?'':d.grupo;
 if(p>=2&&!['Familia','Amistades','Grupo',...(p===2&&miembros.length===2?['Pareja']:[])].includes(grupo))return null;
 const paquetes=[];
 if(d.paquetes!=null){
  if(!Array.isArray(d.paquetes)||!d.paquetes.length||d.paquetes.length>miembros.length)return null;
  const vistos=new Set();
  for(const a of d.paquetes){
   const para=texto(a?.para,40);
   if(!para||!Array.isArray(a.ids)||!a.ids.length||a.ids.length>miembros.length)return null;
   for(const k of a.ids){if(!Number.isInteger(k)||k<0||k>=miembros.length||vistos.has(k))return null;vistos.add(k)}
   paquetes.push({ids:a.ids.slice(),para})
  }
  if(vistos.size!==miembros.length)return null;
 }
 const extra=respuestas(d,compartidas({paquetes,miembros,grupo,breve:d.breve,sorpresa:d.sorpresa,homenaje:d.homenaje}));
 return extra?{...(paquetes.length?{paquetes}:{}),...(d.breve===true?{breve:true}:d.sorpresa===true?{sorpresa:true}:{}),homenaje:d.homenaje,miembros,grupo,...extra}:null;
}
