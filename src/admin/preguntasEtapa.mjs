import {titulo} from '../integrantes.mjs';
import {preguntas,compartidas} from '../ficha.mjs';

const lista=(inicio,items)=>[inicio,items.filter(Boolean).map((s,i)=>(i+1)+'. '+s).join('\n')].join('\n\n');
export const contacto=lista('¡Holaa! 🧡 Para registrar tu pedido en Ajá, ¿me regalas estos datos, porfa?',[
 'Nombre y apellido de quien compra.',
 'Número de WhatsApp con indicativo.',
 'Correo electrónico, si quieres dejarlo.'
]);
export const entrega=lista('¿Me ayudas con los datos para el envío, porfa? 📦',[
 'Nombre y apellido de quien recibe.',
 'Celular de contacto para la entrega, si es diferente al tuyo.',
 'Departamento y ciudad o municipio.',
 '¿Es casco urbano o zona rural?',
 'Barrio o vereda y dirección completa.',
 'Apartamento, torre, interior o indicaciones para llegar, si aplica.'
]);
export const documento='Para completar la guía de la transportadora, ¿me compartes por privado el tipo y número de documento de quien recibe? Solo necesito los datos escritos, sin foto del documento. 🧡';
export const fecha='¿Para qué fecha te gustaría tener tu pedido y en qué municipio lo recibirías? Así puedo revisar el tiempo de preparación y envío antes de acordar la entrega. 🧡';
export const pago='¿Prefieres hacer el pago completo o separar tu pedido con el 50 %? 🧡 Si eliges el anticipo, puedes pagar el otro 50 % cuando tengamos todo listo, antes del envío.';
export const tarjetas='¿Te gustaría que personalicemos las tarjeticas de tu figura? 🧡 Podemos escribirlas con detalles de su personalidad o, si es una sorpresa, con una dedicatoria. También puedes elegir solo la figura con su empaque y guía de cuidados.';
export const memoria='Si quieres, podemos preparar las tarjeticas en memoria de alguien especial. ¿Te gustaría esa opción? Si aparecen varias personas o peluditos, cuéntame a quién dedicamos el homenaje. 🤍';
export function creacion(item,i,n){
 const pet=item.linea==='mascotas',especial=item.linea==='personalizada';
 const prefijo=n>1?'*Creación '+(i+1)+'*\n':'';
 return prefijo+lista('Para hacer tu '+(pet?'peludito':'figurita')+', ¿me ayudas con estos detalles? 🧡',[
 pet?'¿Me compartes foticos de frente, de los lados y de la colita, si tienes?':'¿Me envías fotos donde se vean bien la cara, el pelo y la ropa de cada persona?',
 pet?'¿Qué pose te gustaría y qué manchita o detalle no puede faltar?':especial?'¿Cómo te imaginas la composición y qué detalle no puede faltar?':'¿Qué ropa y pose quieres que usemos? ¿Hay algún detalle que no pueda faltar?',
 item.estilo?.startsWith('Parejita ')?'La pareja va unida en la pose del llavero o en una base compartida. ¿Qué pose prefieres?':'¿De qué tamaño te gustaría?',
 Number(item.medida_cm)>9?'Por la medida sería decorativa. ¿Te gustaría con base?':item.figura_llavero?'Para el llavero, ¿prefieres herraje dorado o plateado y argolla circular o de corazón?':'¿La quieres como llavero o como figura? Si es figura, ¿con base o sin base?',
 item.figura_llavero?'':Number(item.medida_cm)>9?'¿Prefieres resina UV brillante o laca semimate?':'Para la figura, ¿prefieres resina UV brillante o laca semimate? El llavero lleva resina UV.',
 Number(item.accesorios)>0?'¿Cómo se escribe cada nombre para las letras y qué color de cordón te gustaría?':''
 ]);
}
function bloque(nombre,qs){
 return lista('*'+nombre+'*',qs.map(([,l,,ej])=>l+'\n   Ej. '+ej));
}
export function partes(d,regalo){
 const secciones=d.miembros.map((m,i)=>{
  const nombre=titulo(d.miembros,i)+(m.memoria?' · En su memoria':'');
  return [nombre,bloque(nombre,regalo||d.breve?[['nombre','¿Qué nombre o apodo ponemos para '+(m.tipo==='persona'?'esta persona':'este peludito')+'?',20,m.tipo==='persona'?'Santi':'Bruno']]:preguntas(m))];
 });
 const comunes=regalo?[
 ['de','¿De parte de quién va el regalo?',24,'Laura'],
 ['para','¿Para quién es el regalo?',24,'Valentina'],
 ...(d.homenaje?[]:[['ocasion','¿Qué ocasión celebramos?',30,'Cumpleaños']]),
 ['mensaje','¿Qué dedicatoria cortica te gustaría incluir?',60,d.homenaje?'Para recordar todos esos paseos juntos.':'Para que lleves contigo un pedacito de casa.']
 ]:compartidas(d);
 if(comunes.length)secciones.push([regalo?'Dedicatoria':'Datos compartidos',bloque(regalo?'Para tu regalo':'Para compartir',comunes)]);
 const inicio=d.breve?'¿Me compartes el nombre o apodo de cada figura?':regalo?'Para preparar tu regalo sorpresa, ¿me ayudas con estos datos? Puedes usar nombres o apodos. 🧡':'Para personalizar tus tarjeticas, ¿me ayudas con estas preguntas? Puedes responder con frases corticas. 🧡';
 return [['Todas las preguntas',inicio+(d.miembros.length>1?' Si se repite una persona o un peludito, indícame cuál y responde una sola vez.':'')+'\n\n'+secciones.map(x=>x[1]).join('\n\n')],...secciones];
}
