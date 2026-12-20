import { useEffect, useState } from 'react';
import InformacionComercial from './InformacionComercial';
import './App.css';
import './Redes.css';
import './Ajuste.css';
import './Estudio.css';
import Galeria from './Galeria';
import { imagenUrl } from './imagenes';
import { tieneCarritoGuardado } from './carritoLocal';
import Cotizador from './Cotizador';
import TiendaPrueba from './TiendaPrueba.jsx';
import {CHECKOUT_PRUEBA} from './checkoutPrueba.js';
import TiendaSolicitudWeb from './TiendaSolicitudWeb.jsx';
import {SOLICITUD_WEB} from './solicitudWebApi.js';
import { PROMO_ACTIVA, PRECIOS_BASE, precioTexto, dinero } from './promo';
import { TARIFAS } from './envios';

// Ruta base de la página (necesaria para publicar en GitHub Pages)


// CONTACTO Y REDES
const WHATSAPP = '573202651103';
const MENSAJE_HABLEMOS = '¡Hola, Ajá Studio! 👋 Quiero saber más sobre sus figuras.';
const INSTAGRAM = 'https://www.instagram.com/aja_studi0/';
const TIKTOK = 'https://www.tiktok.com/@ajastudio';

// ─────────────────────────────────────────────
// FOTO DE LA PORTADA (la figurita de una personita)
// Para cambiarla, cambia el nombre del archivo.
// El archivo debe estar en public/images/
// ─────────────────────────────────────────────
const FOTO_PORTADA = imagenUrl('portada-nueva.webp');

// ─────────────────────────────────────────────
// ✏️ TEXTO DEL AVISO PROMOCIONAL
// La fecha y los precios nuevos se configuran en src/promo.js.
// ─────────────────────────────────────────────
const PROMO_TEXTO =
  '¡Aprovecha los precios de este año! · Envío gratis en Bogotá y alrededores seleccionados';

// ICONOS
const IconoWhatsApp = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
);

const IconoInstagram = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const IconoTikTok = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
  </svg>
);

// DATOS DE NUESTRAS LÍNEAS
const LINEAS = [
  {
    id: 'personas',
    numero: '01 · PERSONAS',
    categoria: 'Personas',
    titulo: 'Igual, pero mini',
    subtitulo: 'Tu persona favorita en versión mini.',
    imagen: imagenUrl('persona-azul.webp'),
    alt: 'Figura personalizada de una persona',
    color: 'ln-rosa',
    precio: `Individual desde ${precioTexto(PRECIOS_BASE.individualPorCm * 7.5)} · Parejitas desde ${precioTexto(PRECIOS_BASE.pareja7_5cm)}`,
    descripcion:
      'Creamos una figura inspirada en esa persona especial, o en una pareja. Elige entre las tallas S y M. Comparte tus fotografías y cuéntanos cómo quieres que la representemos. Puedes agregar tu mascotica en ambos casos, ya sea individual o parejitas.',
    etiqueta: 'QUÉ INCLUYE',
    incluye: ['Desde 7.5 cm', 'Tallas S y M', 'Pintada a mano', 'Envío según destino', 'Entrega en 7 días hábiles'],
    tipoCotizador: 'personas',
    boton: 'Quiero la mía ↗',
  },
  {
    id: 'mascotas',
    numero: '02 · MASCOTAS',
    categoria: 'Mascotas',
    titulo: 'Ellos, pero mini',
    subtitulo: 'Tu compañero de siempre, en mini.',
    imagen: imagenUrl('estilo-realistas.webp'),
    alt: 'Figura personalizada de una mascota',
    color: 'ln-verde',
    precio: `Desde ${precioTexto(Math.min(PRECIOS_BASE.bonitosYGorditos, PRECIOS_BASE.cabezoncitos, PRECIOS_BASE.individualPorCm * 5))}`,
    descripcion:
      'Cada mascota es única. Por eso puedes escoger el estilo que mejor represente su personalidad.',
    tipoCotizador: 'mascotas',
  },
  {
    id: 'personalizados',
    numero: '03 · CREACIONES ESPECIALES',
    categoria: 'Personalizados',
    titulo: 'Personalizados',
    subtitulo: 'Una idea diferente, una figura especial.',
    imagen: imagenUrl('personalizado-nuevo.webp'),
    alt: 'Figura de una creación especial',
    color: 'ln-amarillo',
    precio: `12 cm · 1 figura ${precioTexto(PRECIOS_BASE.individualPorCm * 12)} · 2 figuras ${precioTexto(PRECIOS_BASE.pareja12cm)}`,
    descripcion:
      '¿Tienes una idea que no encaja en nuestras otras líneas? Cuéntanos qué imaginas y creemos algo especial.',
    etiqueta: 'CREA DESDE CERO',
    incluye: ['Personajes especiales', 'Medidas a tu gusto', 'Envío según destino', 'Entrega en 9 a 11 días hábiles'],
    tipoCotizador: 'personalizada',
    boton: 'Quiero la mía ↗',
  },
];

// ─────────────────────────────────────────────
// ESTILOS CON FOTO
// "foto" es el nombre del archivo dentro de public/images/
// ─────────────────────────────────────────────
const ESTILOS_PERSONA = [
  {
    nombre: 'Individual',
    descripcion: 'Una persona, en mini.',
    precio: `Desde ${precioTexto(PRECIOS_BASE.individualPorCm * 7.5)}`,
    foto: 'estilo-individual.webp',
    color: 'ln-rosa',
  },
  {
    nombre: 'Parejitas',
    descripcion: 'Dos personas, juntas en mini.',
    precio: `Desde ${precioTexto(PRECIOS_BASE.pareja7_5cm)}`,
    foto: 'estilo-parejitas.webp',
    color: 'ln-verde',
  },
];

const ESTILOS_MASCOTA = [
  {
    nombre: 'Bonitos y Gorditos',
    descripcion: 'Tiernos y redonditos.',
    precio: `${precioTexto(PRECIOS_BASE.bonitosYGorditos)} · 5.5 cm`,
    foto: 'estilo-gorditos.webp',
    color: 'ln-rosa',
  },
  {
    nombre: 'Realistas',
    descripcion: 'Fieles a tu mascota.',
    precio: `Desde ${precioTexto(PRECIOS_BASE.individualPorCm * 5)} · 5 cm`,
    foto: 'estilo-realistas.webp',
    color: 'ln-verde',
  },
  {
    nombre: 'Cabezoncitos',
    descripcion: 'Cabezas grandes, mucho carácter.',
    precio: `${precioTexto(PRECIOS_BASE.cabezoncitos)} · 5 cm`,
    foto: 'estilo-cabezoncitos.webp',
    color: 'ln-amarillo',
  },
];

// Qué líneas tienen estilos para elegir
const ESTILOS_POR_LINEA = {
  personas: ESTILOS_PERSONA,
  mascotas: ESTILOS_MASCOTA,
};



const DEMO = import.meta.env.VITE_DEMO === 'true';
const FAQ = [
  ['¿Qué necesito para pedir una figura?', 'Elige el estilo, el tamaño y los detalles en el configurador. Adjunta al menos una fotografía clara de referencia y cuéntanos qué te gustaría que representáramos.'],
  ['¿De qué material están hechas?', 'Las figuras se imprimen en 3D en PLA y se pintan a mano. Puedes elegir el acabado de resina UV o laca mate, según las opciones del cotizador.'],
  ['¿Puedo agregar una mascota o un llavero?', 'Sí. En las líneas Individual y Parejitas puedes añadir una mascota. También puedes elegir llaveros personalizados como accesorios y, si el tamaño lo permite, convertir tu figura en llavero.'],
  ['¿Cómo funciona el pago?', 'El cotizador calcula el valor de los productos, los descuentos, el envío y el anticipo del 50 %. El saldo restante se paga cuando tu pedido esté listo.'],
  ['¿Cuánto cuesta el envío?', 'Bogotá, Soacha, Chía, Cota, Funza, Madrid y Mosquera tienen envío urbano gratis. Nacional: $12.000, gratis desde $150.000. Difícil acceso: $20.000, gratis por más de $250.000. Veredas: $70.000. Los mínimos se calculan después de descuentos. Sujeto a cobertura.'],
  ['¿Puedo hacer un regalo?', 'Sí. En el configurador puedes indicar que es un regalo, escribir el nombre de quien lo recibe y agregar un mensaje personalizado.'],
  ['¿Cuándo estará listo mi pedido?', 'El tiempo depende de la línea de figuras que elijas. Consulta el calendario del cotizador y confirma con el estudio los tiempos de transporte a tu destino.'],
];

function App() {
  const [tipoCotizador, setTipoCotizador] = useState('personas');
  const [subcategoriaCotizador, setSubcategoriaCotizador] = useState('Individual');
  const [seleccionCotizador, setSeleccionCotizador] = useState(0);
  const [cotizadorVisible, setCotizadorVisible] = useState(tieneCarritoGuardado);
  const [cantidadCarrito, setCantidadCarrito] = useState(0);
  const [lineaAbierta, setLineaAbierta] = useState(null);
  const [estilos, setEstilos] = useState({personas:'Individual',mascotas:'Bonitos y Gorditos'});
  const [menu, setMenu] = useState(false);
  const [pedido, setPedido] = useState('');
  const [errorPedido, setErrorPedido] = useState('');
  function abrirCotizador(tipo, subcategoria='') {
    setTipoCotizador(tipo); setSubcategoriaCotizador(subcategoria); setCotizadorVisible(true);
    setSeleccionCotizador(n=>n+1); setMenu(false);
  }
  function irAlCotizador(e) {
    e?.preventDefault(); setMenu(false);
    if(cotizadorVisible) document.getElementById('cotizador')?.scrollIntoView({behavior:'smooth'});
    else abrirCotizador('personas','Individual');
  }
  useEffect(()=>{
    if(seleccionCotizador) requestAnimationFrame(()=>document.getElementById('cotizador')?.scrollIntoView({behavior:'smooth',block:'start'}));
  },[seleccionCotizador]);
  function consultar(e) {
    e.preventDefault();
    const id=pedido.trim().toUpperCase();
    if(!/^AJA-[A-Z0-9]+$/.test(id)){setErrorPedido('Escribe un número de pedido que empiece por AJA-.');return;}
    setErrorPedido('');
    if(DEMO){setErrorPedido('Vista previa: no se abre WhatsApp ni se consulta un pedido real.');return;}
    window.open('https://wa.me/'+WHATSAPP+'?text='+encodeURIComponent('¡Hola, Ajá Studio! Quisiera consultar el estado de mi pedido '+id+'.'),'_blank','noopener,noreferrer');
  }
  const linea = LINEAS.find(l=>l.id===lineaAbierta);
  if(SOLICITUD_WEB)return <TiendaSolicitudWeb/>;
  if(CHECKOUT_PRUEBA)return <TiendaPrueba/>;
  return <main className="aj-site">
    {DEMO && <div className="aj-demo">Vista previa · No realiza pagos ni envía pedidos reales</div>}
    <div className="aj-announcement">{PROMO_ACTIVA?PROMO_TEXTO:`Envío gratis en Bogotá y alrededores seleccionados · Nacional gratis desde ${dinero(TARIFAS[2].minimoGratis)}`}</div>
    <header className="aj-header">
      <a className="aj-logo" href="#inicio" aria-label="Ajá Studio, inicio">ajá<span>STUDIO</span></a>
      <button className="aj-menu" type="button" aria-label={menu?'Cerrar menú':'Abrir menú'} aria-expanded={menu} aria-controls="aj-nav" onClick={()=>setMenu(m=>!m)}>{menu?'×':'☰'}</button>
      <nav className={menu?'aj-nav abierto':'aj-nav'} id="aj-nav" aria-label="Navegación principal">{[['#productos','Colecciones'],['#galeria','Galería'],['#como-pedir','Cómo funciona'],['#faq','Preguntas'],['#seguimiento','Mi pedido']].map(([url,label])=><a key={url} href={url} onClick={()=>setMenu(false)}>{label}</a>)}</nav>
      <a href="#cotizador" className="aj-primary aj-header-cta" onClick={irAlCotizador}>Crea tu mini {cantidadCarrito>0?<span className="aj-count">{cantidadCarrito}</span>:'↗'}</a>
    </header>
    <section className="aj-hero" id="inicio">
      <div className="aj-hero-copy"><span className="aj-kicker">Figuras personalizadas · Hechas en Colombia</span><h1>Pequeñas figuras,<br/><em>grandes historias.</em></h1><p>Tu persona favorita, tu compañero de cuatro patas o esa idea especial. Convertimos lo que amas en una figura única, impresa en 3D y pintada a mano.</p><div className="aj-actions"><a href="#cotizador" onClick={irAlCotizador} className="aj-primary">Crea tu mini ↗</a><a className="aj-outline" href="#galeria">Explora la galería</a></div><div className="aj-hero-foot">Impresión 3D en PLA <span>·</span> Pintadas a mano <span>·</span> Envíos en Colombia</div></div>
      <div className="aj-hero-art"><figure className="aj-hero-main"><img src={FOTO_PORTADA} alt="Figura personalizada en un entorno natural" fetchPriority="high"/></figure><figure className="aj-hero-small"><img src={imagenUrl('estilo-parejitas.webp')} alt="Pareja en miniatura"/><figcaption>Los tuyos, en mini.</figcaption></figure><span className="aj-hero-flower" aria-hidden="true">✿</span></div>
    </section>
    <section className="aj-section aj-collections" id="productos">
      <div id="colecciones" className="aj-anchor"/>
      <div className="aj-section-head"><div><span className="aj-kicker">Colecciones</span><h2>Hay un mini <em>para ti.</em></h2></div><p>Elige tu línea y empieza a personalizar cada detalle.</p></div>
      <div className="aj-collection-grid">{LINEAS.map(l=><article className={'aj-collection-card '+l.color} key={l.id}><button type="button" className="aj-collection-photo" aria-label={`Explorar ${l.titulo}`} aria-expanded={lineaAbierta===l.id} onClick={()=>setLineaAbierta(v=>v===l.id?null:l.id)}><img src={l.imagen} alt={l.alt} loading="lazy"/></button><div className="aj-collection-body"><span className="aj-kicker">{l.categoria}</span><h3>{l.titulo}</h3><p>{l.subtitulo}</p><strong>{l.precio}</strong><button type="button" className="aj-text-button" onClick={()=>setLineaAbierta(v=>v===l.id?null:l.id)}>{lineaAbierta===l.id?'Cerrar opciones':'Explorar estilos'} <span>{lineaAbierta===l.id?'−':'↗'}</span></button></div></article>)}</div>
      {linea && <div className="aj-line-detail" aria-label="Opciones de la colección"><div><span className="aj-kicker">{linea.categoria}</span><h3>{linea.titulo}</h3><p>{linea.descripcion}</p>{linea.incluye&&<ul>{linea.incluye.map(i=><li key={i}>{i}</li>)}</ul>}</div><div>{ESTILOS_POR_LINEA[linea.id]&&<div className="aj-style-grid">{ESTILOS_POR_LINEA[linea.id].map(estilo=><button key={estilo.nombre} type="button" className={estilos[linea.id]===estilo.nombre?'selected':''} aria-pressed={estilos[linea.id]===estilo.nombre} onClick={()=>setEstilos(v=>({...v,[linea.id]:estilo.nombre}))}><img src={imagenUrl(estilo.foto)} alt={estilo.nombre} loading="lazy"/><strong>{estilo.nombre}</strong><small>{estilo.precio}</small></button>)}</div>}<button type="button" className="aj-primary" onClick={()=>abrirCotizador(linea.tipoCotizador,estilos[linea.id])}>Quiero la mía ↗</button></div></div>}
    </section>
    {cotizadorVisible&&<Cotizador tipoInicial={tipoCotizador} subcategoriaInicial={subcategoriaCotizador} seleccionId={seleccionCotizador} onCarrito={setCantidadCarrito}/>}
    <Galeria onCrear={abrirCotizador}/>
    <section className="aj-story" id="nosotros"><div className="aj-story-images"><img src={imagenUrl('estilo-gorditos.webp')} alt="Figura de gato pintada a mano" loading="lazy"/><img src={imagenUrl('llavero-ejemplo.webp')} alt="Llavero personalizado con letras y cordón" loading="lazy"/></div><div><span className="aj-kicker">Regala una historia</span><h2>Algo pequeño.<br/><em>Un significado gigante.</em></h2><p>Para celebrar un logro, recordar a quien quieres o sorprender a alguien especial. Personaliza tu figura con accesorios y un mensaje de regalo.</p><button type="button" className="aj-primary" onClick={()=>abrirCotizador('personas','Individual')}>Crear un regalo ↗</button></div></section>
    <section className="aj-section aj-process" id="como-pedir"><div className="aj-section-head"><div><span className="aj-kicker">Cómo funciona</span><h2>De tu idea <em>a tus manos.</em></h2></div></div><div className="aj-process-grid">{[['01','Personaliza','Elige la figura, sus detalles y el destino. Conoce el valor de tu pedido.'],['02','Confirma','Envía tu solicitud y fotografías. Confirmamos el encargo y eliges cómo pagar.'],['03','Creamos','Imprimimos en 3D, pintamos y terminamos tu figura a mano.'],['04','Recíbela','Cuando esté lista, pagas el saldo. Coordinamos el envío.']].map(([n,t,d])=><article key={n}><span>{n}</span><h3>{t}</h3><p>{d}</p></article>)}</div></section>
    <section className="aj-tracking" id="seguimiento"><div><span className="aj-kicker">¿Ya hiciste tu pedido?</span><h2>Consulta el estado de tu mini.</h2><p>Abre el enlace privado que te enviamos para consultar y pagar. Si lo perdiste, solicita ayuda por WhatsApp con tu referencia.</p></div><form onSubmit={consultar} className="aj-tracking-form"><label htmlFor="aj-pedido">Número de pedido</label><div><input id="aj-pedido" value={pedido} onChange={e=>{setPedido(e.target.value);setErrorPedido('')}} placeholder="AJA-..." required maxLength={32}/><button className="aj-primary" type="submit">Consultar ↗</button></div>{errorPedido&&<p role="status">{errorPedido}</p>}</form></section>
    <section className="aj-section aj-faq" id="faq"><div><span className="aj-kicker">Preguntas frecuentes</span><h2>Todo lo que quieres saber.</h2><p>¿Tienes otra pregunta? <a href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(MENSAJE_HABLEMOS)}`} target="_blank" rel="noopener noreferrer" onClick={e=>{if(DEMO)e.preventDefault()}}>Escríbenos.</a></p></div><div>{FAQ.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
    <footer className="aj-footer"><div><a className="aj-logo" href="#inicio" aria-label="Ajá Studio, inicio">ajá<span>STUDIO</span></a><p>Pequeñas figuras, grandes historias.</p><InformacionComercial consultar/></div><div className="aj-footer-links"><a href="#productos">Colecciones</a><a href="#galeria">Galería</a><a href="#seguimiento">Consultar pedido</a><a href="#faq">Preguntas frecuentes</a></div><div className="aj-social"><a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" aria-label="Instagram de Ajá Studio"><IconoInstagram/></a><a href={TIKTOK} target="_blank" rel="noopener noreferrer" aria-label="TikTok de Ajá Studio"><IconoTikTok/></a><span>© {new Date().getFullYear()} Ajá Studio</span></div></footer>
    {!DEMO&&<a className="aj-whatsapp" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(MENSAJE_HABLEMOS)}`} target="_blank" rel="noopener noreferrer" aria-label="Hablar por WhatsApp"><IconoWhatsApp/> <span>Hablemos</span></a>}
  </main>;
}
export default App;
