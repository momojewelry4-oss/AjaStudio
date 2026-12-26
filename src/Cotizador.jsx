import {usePrevision,AvisoFecha} from './Agenda.jsx';
import {oferta} from './volumen.mjs';
import {usarVolumen} from './usarVolumen';
import {preparar,resumen as resumenFichas} from './integrantes.mjs';
import { useEffect, useRef, useState } from 'react';
import { imagenUrl } from './imagenes';
import {CHECKOUT_PRUEBA} from './checkoutPrueba.js';
import CheckoutPrueba from './CheckoutPrueba.jsx';
import SolicitudWebCheckout from './SolicitudWebCheckout.jsx';
import SolicitudPublica from './SolicitudPublica.jsx';
import {SOLICITUD_WEB} from './solicitudWebApi.js';
import { tieneCarritoGuardado, leerCarrito, guardarCarrito, borrarCarrito } from './carritoLocal';
import './Cotizador.css';
import './Pasos.css';
import './Mostrario.css';
import './Descuento.css';
import CalendarioEntrega from './CalendarioCupos';
import { DEPARTAMENTOS, MUNICIPIOS, TARIFAS, obtenerMunicipio, calcularEnvio } from './envios';
import {
  ajustar,
  PRECIOS_BASE,
  dinero,
  PRECIO_LLAVERO_ACCESORIO_ACTUAL,
} from './promo';
import {
  aClave,
  deClave,
  esDiaDeTrabajo,
  fechaDeEntrega,
  hoy,
  textoFecha,
  useDiasBloqueados,
} from './fechas';

// ═════════════════════════════════════════════════════════════
// ✏️ CÓDIGO DE DESCUENTO  ←←← CAMBIA AQUÍ
// ─────────────────────────────────────────────────────────────
// CODIGO_DESCUENTO: la palabra que escribe el cliente
//   (no importa si la escribe en mayúsculas o minúsculas).
// PORCENTAJE_DESCUENTO: el % que se descuenta del total.
// ═════════════════════════════════════════════════════════════
const MODO_PRIVADO=CHECKOUT_PRUEBA||SOLICITUD_WEB;
const MODO_DEMO = import.meta.env.VITE_DEMO === 'true';
const ETAPAS = ['Tu figura', 'Acabados', 'Accesorios', 'Tu historia'];
const CODIGO_DESCUENTO = 'AJA10';
const PORCENTAJE_DESCUENTO = 10;
// ═════════════════════════════════════════════════════════════

// Estilos de cada línea
const opcionesMascotas = ['Bonitos y Gorditos', 'Realistas', 'Cabezoncitos'];
const opcionesPersonas = ['Individual', 'Parejitas'];

// Tallas de "Igual, pero mini". Cualquier otro tamaño va en Personalizados.
const TALLAS_PERSONA = [
  { letra: 'S', cm: 7.5 },
  { letra: 'M', cm: 9 },
  { letra: 'L', cm: 12 },
];

// Sellado de la figura (sin costo adicional en ninguno de los dos)
const SELLADOS = ['Resina UV', 'Laca mate'];

// Máximo de caracteres del mensaje de regalo (cuenta espacios)
const MENSAJE_MAX = 60;

// Tamaño máximo (en cm) para que la figura pueda ser llavero.
// Las figuras más grandes NO pueden ser llavero (sí pueden llevar llavero accesorio).
const LLAVERO_CM_MAX = 9;

// ─────────────────────────────────────────────
// PRECIOS Y FÓRMULAS
// Para cambiar precios y programar el aumento, abre src/promo.js.
// El cotizador obtiene allí los valores vigentes.
// ─────────────────────────────────────────────

// Precio por centímetro de una figura individual
// 7.5 cm = $75.000 · 9 cm = $90.000 · 12 cm = $120.000
const PRECIO_POR_CM = ajustar(PRECIOS_BASE.individualPorCm);

// Precio de una pareja: se calcula con dos puntos que tú definiste
// 7.5 cm = $130.000  y  12 cm = $200.000
const PAREJA_CM_1 = 7.5;
const PAREJA_PRECIO_1 = ajustar(PRECIOS_BASE.pareja7_5cm);
const PAREJA_CM_2 = 12;
const PAREJA_PRECIO_2 = ajustar(PRECIOS_BASE.pareja12cm);

// Cada centímetro de más en una pareja suma esto (≈ $15.556)
const PAREJA_POR_CM =
  (PAREJA_PRECIO_2 - PAREJA_PRECIO_1) / (PAREJA_CM_2 - PAREJA_CM_1);

// Medidas mínima y máxima que se pueden pedir
const CM_MIN = 3;
const CM_MAX = 30;

// Convertir una figura en llavero no tiene recargo.
const PRECIO_FIGURA_LLAVERO = 0;

// Llavero accesorio adicional (su precio se cambia en promo.js)
const PRECIO_LLAVERO_ACCESORIO = PRECIO_LLAVERO_ACCESORIO_ACTUAL;

// ═════════════════════════════════════════════════════════════
// MASCOTICA ADICIONAL — PRECIOS EN promo.js
// ─────────────────────────────────────────────────────────────
// Es lo que se suma cuando el cliente marca "Quiero agregar una
// mascotica" (en Individual o en Parejitas), según el tamaño (cm).
// Se cobra una mascotica por cada figura o pareja.
// ═════════════════════════════════════════════════════════════
const PRECIO_MASCOTA_POR_TALLA = {
  7.5: ajustar(PRECIOS_BASE.mascotaAdicionalS), // talla S
  12: ajustar(50000),
  9: ajustar(PRECIOS_BASE.mascotaAdicionalM), // talla M
};

// Si algún día hay un tamaño que no está en la lista de arriba,
// se calcula con este valor por centímetro (≈ $4.444 por cm).
const PRECIO_MASCOTA_POR_CM = ajustar(PRECIOS_BASE.mascotaAdicionalM) / 9;

const precioMascotaAdicional = (cm) =>
  PRECIO_MASCOTA_POR_TALLA[cm] ??
  Math.round((cm * PRECIO_MASCOTA_POR_CM) / 1000) * 1000;
// ═════════════════════════════════════════════════════════════

// Mascotas con medida fija: estilo → precio y medida
const MASCOTAS_FIJAS = {
  'Bonitos y Gorditos': { precio: ajustar(PRECIOS_BASE.bonitosYGorditos), cm: 5.5 },
  Cabezoncitos: { precio: ajustar(PRECIOS_BASE.cabezoncitos), cm: 5 },
};

// Precio de UNA figura individual según los cm
const precioIndividual = (cm) => Math.round(cm * PRECIO_POR_CM);

// Precio de UNA pareja según los cm (redondeado a los $1.000)
const precioPareja = (cm) =>
  Math.round(
    (PAREJA_PRECIO_1 + (cm - PAREJA_CM_1) * PAREJA_POR_CM) / 1000
  ) * 1000;

// Personalizados: cada 2 figuras cuentan como una pareja
// (así 12 cm: 1 figura = $120.000 y 2 figuras = $200.000)
const precioCreacion = (cm, cantidad) =>
  Math.floor(cantidad / 2) * precioPareja(cm) +
  (cantidad % 2) * precioIndividual(cm);

// ¿Este tipo de figura deja escoger los cm libremente?
// Personas: tallas S, M y L. Personalizados y mascotas realistas: cm libres.
const esMedidaLibre = (tipo, subcategoria) =>
  tipo === 'personalizada' || (tipo === 'mascotas' && subcategoria === 'Realistas');

// Medidas rápidas que aparecen en la lista
const medidasRapidas = (tipo) =>
  tipo === 'mascotas' ? ['5', '6.5'] : ['12', '15', '20'];

// Medida con la que arranca cada tipo
function medidaPorDefecto(tipo, subcategoria) {
  if (tipo === 'personalizada') return '12';
  if (tipo === 'personas') return String(TALLAS_PERSONA[0].cm);
  if (tipo === 'mascotas' && subcategoria === 'Realistas') return '5';
  return '';
}

// Deja la subcategoría correcta para cada tipo de figura
function normalizarSub(tipo, subcategoria) {
  if (tipo === 'mascotas') {
    return opcionesMascotas.includes(subcategoria)
      ? subcategoria
      : 'Bonitos y Gorditos';
  }
  if (tipo === 'personas') {
    return opcionesPersonas.includes(subcategoria) ? subcategoria : 'Individual';
  }
  return null;
}

// "figura", "figuras", "pareja" o "parejas"
function unidadTexto(tipo, subcategoria, n) {
  if (tipo === 'personas' && subcategoria === 'Parejitas') {
    return n === 1 ? 'pareja' : 'parejas';
  }
  return n === 1 ? 'figura' : 'figuras';
}

// Devuelve el precio total de las figuras, o null si falta cotizar
function calcularPrecioFigura({ tipo, cm, cantidad, subcategoria }) {
  if (tipo === 'mascotas' && !esMedidaLibre(tipo, subcategoria)) {
    const fija = MASCOTAS_FIJAS[subcategoria];
    return fija ? fija.precio * cantidad : null;
  }

  // Desde aquí los cm son obligatorios
  if (!Number.isFinite(cm) || cm < CM_MIN || cm > CM_MAX) return null;

  if (tipo === 'personalizada') return precioCreacion(cm, cantidad);

  if (tipo === 'personas') {
    return subcategoria === 'Parejitas'
      ? precioPareja(cm) * cantidad
      : precioIndividual(cm) * cantidad;
  }

  if (tipo === 'mascotas') return precioIndividual(cm) * cantidad; // Realistas

  return null;
}

// ─────────────────────────────────────────────
// MOSTRARIO DE LLAVEROS
// Cada color tiene: nombre, "fondo" (color de respaldo) y "foto"
// (nombre del archivo dentro de public/images/mostrario/).
// Si la foto existe, se muestra; si no, se ve el color de respaldo.
// ─────────────────────────────────────────────


const cuadros = (color) =>
  `repeating-conic-gradient(${color} 0% 25%, #ffffff 0% 50%) 0 0 / 12px 12px`;

const jaspeado = (base, motas) =>
  `repeating-linear-gradient(45deg, ${base} 0 5px, ${motas} 5px 8px)`;

const CORDONES = [
  { nombre: 'Verde', fondo: '#2e9e4f', foto: 'cordon-verde.webp' },
  { nombre: 'Celeste', fondo: '#7fd3f0', foto: 'cordon-celeste.webp' },
  { nombre: 'Amarillo', fondo: '#f5d935', foto: 'cordon-amarillo.webp' },
  { nombre: 'Azul jaspeado', fondo: jaspeado('#1f3fbf', '#0b1a5e'), foto: 'cordon-azul-jaspeado.webp' },
  { nombre: 'Vinotinto jaspeado', fondo: jaspeado('#7a1f2e', '#2b0b12'), foto: 'cordon-vinotinto-jaspeado.webp' },
  { nombre: 'Negro con blanco', fondo: jaspeado('#1c1c1c', '#e8e8e8'), foto: 'cordon-negro-con-blanco.webp' },
  { nombre: 'Lila', fondo: '#b99be8', foto: 'cordon-lila.webp' },
  { nombre: 'Fucsia', fondo: '#e8238f', foto: 'cordon-fucsia.webp' },
  { nombre: 'Blanco jaspeado', fondo: jaspeado('#f3f3f3', '#8a8a8a'), foto: 'cordon-blanco-jaspeado.webp' },
  { nombre: 'Beige', fondo: '#dcc7a1', foto: 'cordon-beige.webp' },
  { nombre: 'Negro reflectivo', fondo: jaspeado('#111111', '#bdbdbd'), foto: 'cordon-negro-reflectivo.webp' },
  { nombre: 'Rosado', fondo: '#f4a6c0', foto: 'cordon-rosado.webp' },
  { nombre: 'Naranja', fondo: '#f58a1f', foto: 'cordon-naranja.webp' },
];

const CINTAS = [
  { nombre: 'Rosado cuadros', fondo: cuadros('#f3b6c8'), foto: 'cinta-rosado-cuadros.webp.webp' },
  { nombre: 'Negro cuadros', fondo: cuadros('#1c1c1c'), foto: 'cinta-negro-cuadros.webp' },
  { nombre: 'Azul cuadros', fondo: cuadros('#7fb3e6'), foto: 'cinta-azul-cuadros.webp' },
  { nombre: 'Café cuadros', fondo: cuadros('#8b5a44'), foto: 'cinta-cafe-cuadros.webp' },
  { nombre: 'Amarillo cuadros', fondo: cuadros('#f2d46a'), foto: 'cinta-amarillo-cuadros.webp' },
  { nombre: 'Verde cuadros', fondo: cuadros('#2f8f6b'), foto: 'cinta-verde-cuadros.webp' },
  { nombre: 'Gris cuadros', fondo: cuadros('#9a9a9a'), foto: 'cinta-gris-cuadros.webp' },
  { nombre: 'Rojo cuadros', fondo: cuadros('#d23a3a'), foto: 'cinta-rojo-cuadros.webp' },
];

const LETRAS = [
  { nombre: 'Plateadas', fondo: 'linear-gradient(135deg, #f4f4f4, #9a9a9a)', foto: 'letras-plateadas.webp' },
  { nombre: 'Doradas', fondo: 'linear-gradient(135deg, #f7e08a, #c9971c)', foto: 'letras-doradas.webp' },
  {
    nombre: 'Pasteles (verde, amarillo, azul, rosa, morado y otros)',
    fondo: 'conic-gradient(#f7a8c4, #ffe29a, #a9e3c2, #a8c8f7, #d2b2f5, #f7a8c4)',
    foto: 'letras-pasteles.webp',
  },
];

// Muestrario de colores para elegir con un clic
function Mostrario({ opciones, valor, onElegir, nombre }) {
  return (
    <div className="mostrario" role="radiogroup" aria-label={nombre}>
      {opciones.map((op) => (
        <button
          type="button"
          key={op.nombre}
          role="radio"
          aria-checked={valor === op.nombre}
          className={`muestra ${valor === op.nombre ? 'activa' : ''}`}
          onClick={() => onElegir(op.nombre)}
          title={op.nombre}
        >
          <span className="muestra-color" style={{ background: op.fondo }}>
            {op.foto && (
              <img
                src={imagenUrl('mostrario/'+op.foto)}
                alt=""
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            )}
          </span>
          <small>{op.nombre}</small>
        </button>
      ))}
    </div>
  );
}

// TIEMPOS DE ENTREGA (días hábiles desde el anticipo)
function tiempoEntrega(tipo, subcategoria) {
  if (tipo === 'personalizada') return '10 a 12 días hábiles';
  if (tipo === 'mascotas' && subcategoria !== 'Realistas') return '6 días hábiles';
  return '8 días hábiles';
}

// Los mismos tiempos, pero como número para el calendario.
// En "10 a 12 días" se usa el más largo (12) para no prometer de más.
function diasProduccion(tipo, subcategoria) {
  if (tipo === 'personalizada') return 12;
  if (tipo === 'mascotas' && subcategoria !== 'Realistas') return 6;
  return 8;
}

// Próximo día hábil (el mismo día si ya es hábil)
function proximoDiaHabil(fecha, bloqueados) {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  for (let i = 0; i < 60 && !esDiaDeTrabajo(d, bloqueados); i += 1) {
    d.setDate(d.getDate() + 1);
  }
  return d;
}

// ─────────────────────────────────────────────
// ENVÍO DEL PEDIDO
// WHATSAPP: número con indicativo de país, sin + ni espacios.
// CLOUDINARY: donde se guardan las fotos y comprobantes.
// SHEETS_URL: dirección de tu Google Apps Script (termina en /exec).
//   Ahí se guarda cada pedido en tu hoja de cálculo.
// LLAVE_BREB: llave donde reciben los pagos.
// ─────────────────────────────────────────────
const WHATSAPP = '573202651103';
// El flujo heredado queda únicamente en la demostración sin datos reales.
const LLAVE_BREB = 'LLAVE-DEMO';
async function subirFoto(){throw Error('Utiliza la solicitud privada del taller');}
async function guardarPedido(){throw Error('Utiliza la solicitud privada del taller');}

let contadorLlaveros = 0;

const crearLlavero = () => ({
  id: ++contadorLlaveros,
  nombre: '',
  cordon: '',
  cinta: '',
  letras: 'Plateadas',
  herraje: 'Plateado',
  forma: 'Circular',
});

// Firma de precios: si se modifica una tarifa de producto, no se restaura un
// carrito antiguo con un importe desactualizado.
const FIRMA_CARRITO = JSON.stringify([3, PRECIO_POR_CM, PAREJA_PRECIO_1, PAREJA_PRECIO_2,
  PRECIO_FIGURA_LLAVERO, PRECIO_LLAVERO_ACCESORIO, PRECIO_MASCOTA_POR_TALLA,
  MASCOTAS_FIJAS]);

function FotoReferencia({foto, onQuitar}) {
  const imagen = useRef(null);
  useEffect(() => {
    const u = URL.createObjectURL(foto);
    if (imagen.current) imagen.current.src = u;
    return () => URL.revokeObjectURL(u);
  }, [foto]);
  return <figure><img ref={imagen} alt="Fotografía de referencia" />
    <button type="button" onClick={onQuitar} aria-label={`Quitar ${foto.name}`}>×</button>
    <figcaption>{foto.name}</figcaption></figure>;
}

// Datos de envío vacíos
const ENVIO_VACIO = {
  nombre: '',
  tipoDocumento: 'CC',
  documento: '',
  celular: '',
  correo: '',
  departamento: '',
  codigoMunicipio: '',
  ciudad: '',
  areaEntrega: '',
  tipoDireccion: 'Casa',
  direccion: '',
  complemento: '',
  barrio: '',
};

// Número único de pedido (se usa en Google Sheets y en WhatsApp)
const crearIdPedido = () => 'AJA-' + Date.now().toString(36).toUpperCase();

function Cotizador({
  tipoInicial = 'personalizada',
  subcategoriaInicial = '',
  seleccionId = 0,
  onCarrito,
}) {
  const subInicial = normalizarSub(tipoInicial, subcategoriaInicial);

  // TIPO DE FIGURA
  const [tipo, setTipo] = useState(tipoInicial);
  const [subcategoria, setSubcategoria] = useState(subInicial);

  // CARACTERÍSTICAS DE LA FIGURA
  const [medida, setMedida] = useState(medidaPorDefecto(tipoInicial, subInicial));
  const [otraMedida, setOtraMedida] = useState('');
  const [cantidad, setCantidad] = useState(1);

  // MASCOTICA ADICIONAL (solo para Individual y Parejitas)
  const [conMascota, setConMascota] = useState(false);

  // FIGURA CONVERTIDA EN LLAVERO
  const [figuraLlavero, setFiguraLlavero] = useState(false);
  const [herrajeFigura, setHerrajeFigura] = useState('Plateado');
  const [formaFigura, setFormaFigura] = useState('Circular');

  // Respuesta obligatoria: '' (sin elegir), 'si' o 'no'
  const [respFiguraLlavero, setRespFiguraLlavero] = useState('');

  // SELLADO DE LA FIGURA: '' (sin elegir), 'Resina UV' o 'Laca mate'
  const [sellado, setSellado] = useState('');

  // LLAVEROS ACCESORIOS (puede haber varios, cada uno con su nombre)
  const [conLlavero, setConLlavero] = useState(false);
  const [llaveros, setLlaveros] = useState([]);
  const [respLlaveros, setRespLlaveros] = useState(''); // '', 'si' o 'no'

  // BASE (opcional, sin costo)
  const [conBase, setConBase] = useState(false);

  // DESCRIPCIÓN Y FOTOGRAFÍAS
  const [descripcion, setDescripcion] = useState('');
  const [fotos, setFotos] = useState([]);

  // REGALO
  const [esRegalo, setEsRegalo] = useState(false);
  const [regaloPara, setRegaloPara] = useState('');
  const [regaloMensaje, setRegaloMensaje] = useState('');

  // CARRITO Y MENSAJES
  const [carrito, setCarrito] = useState([]);
  const [etapa, setEtapa] = useState(0);
  const [guardarLocal, setGuardarLocal] = useState(()=>!MODO_PRIVADO&&tieneCarritoGuardado());
  const [carritoListo, setCarritoListo] = useState(()=>MODO_PRIVADO||!tieneCarritoGuardado());
  const [notaGuardado, setNotaGuardado] = useState('');
  const [mensaje, setMensaje] = useState('');

  // CÓDIGO DE DESCUENTO
  const [codigoEscrito, setCodigoEscrito] = useState('');
  const [descuentoActivo, setDescuentoActivo] = useState(false);
  const [mensajeCodigo, setMensajeCodigo] = useState('');

  // FECHA EN LA QUE EL CLIENTE NECESITA EL PEDIDO (opcional)
  // y días bloqueados que se leen de tu hoja de Google Sheets
  const [fechaEntrega, setFechaEntrega] = useState('');
  const bloqueados = useDiasBloqueados(MODO_PRIVADO);

  // CASILLA: "Estoy consciente de la fecha de entrega" (obligatoria)
  const [aceptaFecha, setAceptaFecha] = useState(false);
  const [errorFecha, setErrorFecha] = useState('');

  // Cada vez que suba este número, la página baja al calendario
  const [irAlCalendario, setIrAlCalendario] = useState(0);

  // PASOS DEL PEDIDO: carrito → pago → envio → listo
  const [paso, setPaso] = useState('carrito');
  const [comprobante, setComprobante] = useState(null);
  const [llaveCopiada, setLlaveCopiada] = useState(false);
  const [envio, setEnvio] = useState(ENVIO_VACIO);
  const [urlWhatsapp, setUrlWhatsapp] = useState('');
  const [numeroPedido, setNumeroPedido] = useState('');
  const [estadoEnvio, setEstadoEnvio] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let activo = true;
    if (MODO_PRIVADO || !tieneCarritoGuardado()) return undefined;
    leerCarrito(FIRMA_CARRITO).then(productos => {
      if (!activo) return;
      setCarrito(productos);
      if (!productos.length) { setGuardarLocal(false); setNotaGuardado('El carrito anterior venció o sus precios cambiaron.'); }
    }).catch(() => {
      if (activo) { setGuardarLocal(false); setNotaGuardado('No pudimos recuperar tu carrito.'); }
    }).finally(() => { if (activo) setCarritoListo(true); });
    return () => { activo = false; };
  }, []);

  useEffect(() => {
    if (!carritoListo || MODO_DEMO || MODO_PRIVADO) return;
    if (guardarLocal && carrito.length && paso !== 'listo') {
      guardarCarrito(carrito, FIRMA_CARRITO)
        .then(() => setNotaGuardado('Guardado en este dispositivo.'))
        .catch(() => { setNotaGuardado('No se pudo guardar el carrito.'); setGuardarLocal(false); });
    } else if (tieneCarritoGuardado() || guardarLocal) {
      borrarCarrito().catch(() => {});
    }
  }, [carrito, guardarLocal, carritoListo, paso]);

  useEffect(() => { onCarrito?.(paso === 'listo' ? 0 : carrito.length); }, [carrito.length, paso, onCarrito]);

  const nombreTipo = {
    personalizada: 'Personalizados',
    personas: 'Igual, pero mini',
    mascotas: 'Ellos, pero mini',
  };

  function limpiarFormulario(tipoNuevo, subNueva) {
    setMedida(medidaPorDefecto(tipoNuevo, subNueva));
    setOtraMedida('');
    setCantidad(1);
    setConMascota(false);
    setFiguraLlavero(false);
    setHerrajeFigura('Plateado');
    setFormaFigura('Circular');
    setRespFiguraLlavero('');
    setSellado('');
    setConLlavero(false);
    setLlaveros([]);
    setRespLlaveros('');
    setConBase(false);
    setDescripcion('');
    setFotos([]);
    setEsRegalo(false);
    setRegaloPara('');
    setRegaloMensaje('');
    setEtapa(0);
  }

  // CUANDO ELIGEN "CÓMO QUIERO LA MÍA" EN UNA LÍNEA:
  // ACTUALIZAR EL FORMULARIO SIN BORRAR EL CARRITO.
  useEffect(() => {
    const sub = normalizarSub(tipoInicial, subcategoriaInicial);
    setTipo(tipoInicial);
    setSubcategoria(sub);
    limpiarFormulario(tipoInicial, sub);
    setMensaje('');
  }, [tipoInicial, subcategoriaInicial, seleccionId]);

  // Si el carrito queda vacío, volver al primer paso
  useEffect(() => {
    if (carrito.length === 0 && paso !== 'listo') setPaso('carrito');
  }, [carrito.length, paso]);

  // Al agregar una figura, mostrar el resumen compacto del carrito
  useEffect(() => {
    if (irAlCalendario === 0) return undefined;

    const temporizador = setTimeout(() => {
      document
        .getElementById('carrito-panel')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 250);

    return () => clearTimeout(temporizador);
  }, [irAlCalendario]);

  useEffect(() => {
    if (!['solicitud_publica','solicitud_web'].includes(paso)) return;
    document.getElementById('carrito-panel')?.scrollIntoView({behavior:'smooth',block:'start'});
  }, [paso]);

  // CAMBIO DE TIPO DE FIGURA (la lista de arriba)
  function cambiarTipo(nuevoTipo) {
    const sub = normalizarSub(nuevoTipo, null);
    setTipo(nuevoTipo);
    setSubcategoria(sub);
    setMedida(medidaPorDefecto(nuevoTipo, sub));
    setOtraMedida('');
    setConMascota(false);
    setMensaje('');
  }

  // CAMBIO DE ESTILO (mascotas) O DE INDIVIDUAL / PAREJITAS (personas)
  function cambiarSubcategoria(opcion) {
    setSubcategoria(opcion);
    if (tipo === 'mascotas') {
      setMedida(medidaPorDefecto('mascotas', opcion));
      setOtraMedida('');
    }
  }

  // MEDIDA EN CM Y PRECIOS EN VIVO
  const medidaLibre = esMedidaLibre(tipo, subcategoria);
  const cm = medida === 'otra' ? Number(otraMedida) : Number(medida);
  const cmValido = Number.isFinite(cm) && cm >= CM_MIN && cm <= CM_MAX;

  // ¿La figura es muy grande para ser llavero? (más de 9 cm)
  const tamanoGrande = (tipo==='personas'||medidaLibre) && Number.isFinite(cm) && cm > LLAVERO_CM_MAX;

  // Si cambian a un tamaño grande, se quita la opción de figura-llavero
  useEffect(() => {
    if (tamanoGrande && figuraLlavero) setFiguraLlavero(false);
  }, [tamanoGrande, figuraLlavero]);

  const precioFigura = calcularPrecioFigura({
    tipo,
    cm,
    cantidad,
    subcategoria,
  });

  // Mascotica adicional: un precio por cada figura o pareja, según la talla
  const puedeMascota = tipo === 'personas';
  const mascotaActiva = puedeMascota && conMascota;
  const precioMascotaUnidad = puedeMascota && cmValido ? precioMascotaAdicional(cm) : 0;
  const precioMascota = mascotaActiva ? precioMascotaUnidad * cantidad : 0;

  // Solo se cobran los accesorios que el cliente elige añadir.
  const precioLlaveros = conLlavero ? llaveros.length * PRECIO_LLAVERO_ACCESORIO : 0;

  // La figura como llavero conserva el precio de la figura.
  const precioFiguraLlavero = figuraLlavero ? PRECIO_FIGURA_LLAVERO * cantidad : 0;

  const extras = precioLlaveros + precioFiguraLlavero + precioMascota;

  const totalProducto = precioFigura === null ? null : precioFigura + extras;

  const unidad = unidadTexto(tipo, subcategoria, cantidad);

  // ¿Quiere que la figurita sea llavero? Respuesta obligatoria.
  // Si la figura mide más de 9 cm la respuesta es "No" automáticamente.
  const decisionFiguraLlavero = tamanoGrande ? 'no' : respFiguraLlavero;

  // Sellado final: si la figura es llavero, siempre es resina UV
  const selladoFinal = figuraLlavero ? 'Resina UV' : sellado;

  // FIGURA COMO LLAVERO: no se combina con la base ni con tamaños grandes
  function elegirFiguraLlavero(valor) {
    if (valor === 'si') {
      if (conBase || tamanoGrande) return;
      setFiguraLlavero(true);
    } else {
      setFiguraLlavero(false);
    }
    setRespFiguraLlavero(valor);
  }

  // LLAVEROS ACCESORIOS: respuesta obligatoria (Sí / No)
  function elegirLlaveros(valor) {
    setRespLlaveros(valor);

    if (valor === 'si') {
      setConLlavero(true);
      if (llaveros.length === 0) setLlaveros([crearLlavero()]);
    } else {
      setConLlavero(false);
      setLlaveros([]);
    }
  }

  function agregarLlavero() {
    setLlaveros((actual) => [...actual, crearLlavero()]);
  }

  function quitarLlavero(id) {
    const resto = llaveros.filter((llavero) => llavero.id !== id);
    setLlaveros(resto);

    // Si quita el último llavero, cuenta como "No"
    if (resto.length === 0) {
      setConLlavero(false);
      setRespLlaveros('no');
    }
  }

  function cambiarLlavero(id, campo, valor) {
    setLlaveros((actual) =>
      actual.map((llavero) => {
        if (llavero.id !== id) return llavero;
        return { ...llavero, [campo]: valor };
      })
    );
  }

  // Validación de cada pantalla, además de la comprobación final.
  function errorEtapa(n) {
    if (n === 0 && medidaLibre && !cmValido)
      return `Indica una medida válida entre ${CM_MIN} y ${CM_MAX} cm.`;
    if (n === 1) {
      if (figuraLlavero && tamanoGrande) return 'Las figuras de más de 9 cm no pueden ser llavero.';
      if (!decisionFiguraLlavero) return 'Elige si quieres convertir tu figurita en llavero (Sí o No).';
      if (!selladoFinal) return 'Elige el sellado de tu figura: resina UV o laca mate.';
    }
    if (n === 2) {
      if (!respLlaveros) return 'Elige si quieres agregar llaveros personalizados (Sí o No).';
      if (conLlavero) {
        const i = llaveros.findIndex(l => !l.nombre.trim() || !l.cordon || !l.cinta);
        if (i !== -1) return `Completa el nombre, el cordón y la cinta del llavero ${i+1}.`;
      }
    }
    if (n === 3) {
      if (SOLICITUD_WEB && fotos.length>4) return 'Adjunta máximo cuatro fotos por figura.';
      if (!CHECKOUT_PRUEBA && !fotos.length) return 'Agrega al menos una fotografía de referencia para continuar.';
      if (esRegalo && !regaloPara.trim()) return 'Escribe el nombre de la persona que recibirá el regalo.';
      if (esRegalo && !regaloMensaje.trim()) return 'Escribe el mensaje especial del regalo.';
    }
    return '';
  }

  function moverEtapa(n) {
    if (n > etapa) {
      const error = errorEtapa(etapa);
      if (error) { setMensaje(error); return; }
    }
    setMensaje(''); setEtapa(n);
    requestAnimationFrame(() => document.getElementById('aj-wizard')?.scrollIntoView({behavior:'smooth',block:'start'}));
  }

  function agregarAlCarrito() {
    setMensaje('');
    if (enviando || !carritoListo || ((SOLICITUD_WEB||paso==='solicitud_publica')&&paso!=='carrito')) return;
    if (paso === 'listo') {
      setMensaje('Tu pedido ya fue enviado. Pulsa "Hacer otro pedido" para empezar uno nuevo.');
      return;
    }
    for (let n=0; n<ETAPAS.length; n++) {
      const error=errorEtapa(n);
      if(error){setEtapa(n);setMensaje(error);return;}
    }

    const nuevoProducto = {
      id: `${Date.now()}-${Math.random()}`,

      tipo,
      nombreTipo: nombreTipo[tipo],
      subcategoria: tipo === 'personalizada' ? null : subcategoria,

      medidaCm: tipo === 'personas' || medidaLibre ? cm : MASCOTAS_FIJAS[subcategoria].cm,
      // Medida final de la figura
      medida:
        tipo === 'personas'
          ? `Talla ${TALLAS_PERSONA.find((t) => t.cm === cm)?.letra ?? ''} · ${cm} cm`
          : medidaLibre
            ? `${cm} cm`
            : `${MASCOTAS_FIJAS[subcategoria].cm} cm`,

      cantidad,
      precioFigura,

      // Mascotica adicional
      conMascota: mascotaActiva,
      precioMascota,

      // La figura convertida en llavero
      figuraLlavero,
      herrajeFigura: figuraLlavero ? herrajeFigura : '',
      formaFigura: figuraLlavero ? formaFigura : '',
      precioFiguraLlavero,

      // Llaveros accesorios
      llaveros: conLlavero
        ? llaveros.map((l) => ({
            ...l,
            nombre: l.nombre.trim(),
            forma: tipo === 'mascotas' ? l.forma : '',
          }))
        : [],

      precioLlaveros,

      base: conBase,
      sellado: selladoFinal,

      descripcion,
      fotos: [...fotos],

      // Regalo
      esRegalo,
      regaloPara: esRegalo ? regaloPara.trim() : '',
      regaloMensaje: esRegalo ? regaloMensaje.trim().slice(0, MENSAJE_MAX) : '',
    };

    // Agregar sin eliminar los productos anteriores.
    setCarrito((actual) => [...actual, nuevoProducto]);

    // Una modificación del carrito obliga a revisar el anticipo.
    setComprobante(null);
    setPaso('carrito');
    setEstadoEnvio('');

    // La fecha de entrega puede cambiar: hay que confirmarla de nuevo
    setAceptaFecha(false);
    setErrorFecha('');

    setMensaje('¡Tu figura se agregó al carrito!');
    limpiarFormulario(tipo, subcategoria);

    // Bajar hasta el calendario
    setIrAlCalendario((n) => n + 1);
  }

  // ELIMINAR PRODUCTO
  function eliminarDelCarrito(id) {
    if (enviando || paso === 'listo' || ((SOLICITUD_WEB||paso==='solicitud_publica')&&paso!=='carrito')) return;
    setCarrito((actual) => actual.filter((producto) => producto.id !== id));
    setComprobante(null);
    setPaso('carrito');
    setEstadoEnvio('');
    setAceptaFecha(false);
    setErrorFecha('');
  }

  // RESUMEN DEL CARRITO
  const fichasCarrito=preparar(carrito.map(p=>({linea:p.tipo,estilo:p.subcategoria,cantidad:p.cantidad,conMascota:p.conMascota})));
  const carritoTieneCotizacion = carrito.some(
    (producto) => producto.precioFigura === null
  );

  // Subtotal (antes del descuento)
  const totalConocido = carrito.reduce(
    (total, producto) =>
      total +
      (producto.precioFigura ?? 0) +
      producto.precioLlaveros +
      producto.precioFiguraLlavero +
      (producto.precioMascota ?? 0),
    0
  );

  // El descuento afecta únicamente los productos. El mínimo de envío gratis
  // se evalúa antes del descuento por volumen, sin sumar el costo del propio envío.
  const cupon = descuentoActivo
    ? Math.round((totalConocido * PORCENTAJE_DESCUENTO) / 100)
    : 0;
  const tarifasVol=usarVolumen();
  const vol=oferta(carrito,tarifasVol.tasas,cupon);
  const valorDescuento=vol.descuento;
  const baseEnvio=totalConocido-(vol.usa?0:cupon);
  const subtotalNeto = totalConocido - valorDescuento;
  const municipioSeleccionado = obtenerMunicipio(envio.departamento, envio.codigoMunicipio);
  const resultadoEnvio = calcularEnvio(envio, baseEnvio);
  const costoEnvio = resultadoEnvio?.costo ?? null;
  const totalFinal = costoEnvio === null ? null : subtotalNeto + costoEnvio;
  const anticipo = totalFinal === null ? null : Math.ceil(totalFinal / 2);
  const saldo = totalFinal === null ? null : totalFinal - anticipo;

  // ─────────────────────────────────────────
  // FECHA DE ENTREGA
  // El pedido tarda lo que tarde su figura más demorada.
  // ─────────────────────────────────────────
  const diasPedido = carrito.reduce(
    (mayor, p) => Math.max(mayor, diasProduccion(p.tipo, p.subcategoria)),
    0
  );

  const agenda=usePrevision(diasPedido);
  const primeraFecha = agenda?.lista ? deClave(agenda.lista) :
    diasPedido > 0 ? fechaDeEntrega(hoy(), diasPedido, bloqueados) : null;

  // La fecha del cliente se respeta siempre que no sea un día pasado
  // ni un día de agenda llena.
  const fechaFinal =
    fechaEntrega &&
    !bloqueados.has(fechaEntrega) &&
    deClave(fechaEntrega) >= hoy()
      ? fechaEntrega
      : '';

  // Es TENTATIVA si es anterior a la primera fecha posible
  // o si cae en sábado, domingo o festivo (día no hábil).
  const esTentativa = Boolean(
    fechaFinal &&
      primeraFecha &&
      (deClave(fechaFinal) < primeraFecha ||
        !esDiaDeTrabajo(deClave(fechaFinal), bloqueados))
  );

  // FECHA SEGURA: el próximo día hábil, nunca antes de la primera fecha posible.
  // Si el cliente no eligió fecha, es la primera fecha posible.
  let fechaSegura = primeraFecha;
  if (fechaFinal && primeraFecha) {
    const elegidaFecha = deClave(fechaFinal);
    fechaSegura = proximoDiaHabil(
      elegidaFecha > primeraFecha ? elegidaFecha : primeraFecha,
      bloqueados
    );
  }

  // Si cambia la fecha segura o la fecha elegida, hay que volver a confirmar
  const claveSegura = fechaSegura ? aClave(fechaSegura) : '';
  useEffect(() => {
    setAceptaFecha(false);
    setErrorFecha('');
  }, [claveSegura, fechaFinal]);

  // ─────────────────────────────────────────
  // CÓDIGO DE DESCUENTO
  // ─────────────────────────────────────────
  function aplicarCodigo() {
    if (paso !== 'carrito' || enviando) return;
    setComprobante(null);
    const escrito = codigoEscrito.trim().toUpperCase();

    if (!escrito) {
      setDescuentoActivo(false);
      setMensajeCodigo('Escribe tu código de descuento.');
      return;
    }

    if (escrito === CODIGO_DESCUENTO.trim().toUpperCase()) {
      setDescuentoActivo(true);
      setMensajeCodigo(`¡Código aplicado! ${PORCENTAJE_DESCUENTO} % de descuento.`);
    } else {
      setDescuentoActivo(false);
      setMensajeCodigo('Ese código no es válido. Revísalo e inténtalo de nuevo.');
    }
  }

  function quitarCodigo() {
    if (paso !== 'carrito' || enviando) return;
    setComprobante(null);
    setDescuentoActivo(false);
    setCodigoEscrito('');
    setMensajeCodigo('');
  }

  // ─────────────────────────────────────────
  // PASOS: PAGO → ENVÍO → WHATSAPP
  // ─────────────────────────────────────────
  function irAPago() {
    if (carrito.length === 0 || enviando) return;
    if (!resultadoEnvio) {
      setEstadoEnvio('Selecciona el departamento, municipio y tipo de entrega antes de continuar.');
      document.getElementById('destino-envio')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!aceptaFecha) {
      setErrorFecha(
        'Marca la casilla para aceptar el plazo estimado de preparación.'
      );
      document
        .getElementById('fecha-confirmar')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setErrorFecha('');
    setEstadoEnvio('');
    setPaso(SOLICITUD_WEB?'solicitud_web':CHECKOUT_PRUEBA?'checkout_prueba':MODO_DEMO?'pago':'solicitud_publica');
  }

  async function copiarLlave() {
    try {
      await navigator.clipboard.writeText(LLAVE_BREB);
      setLlaveCopiada(true);
      setTimeout(() => setLlaveCopiada(false), 2000);
    } catch {
      // Si el navegador no deja copiar, la llave sigue visible
    }
  }

  function irAEnvio() {
    if (!resultadoEnvio) {
      setPaso('carrito');
      setEstadoEnvio('Confirma el destino antes de pagar.');
      return;
    }
    if (!MODO_DEMO && !carritoTieneCotizacion && !comprobante) {
      setEstadoEnvio('Adjunta el comprobante de pago del anticipo para continuar.');
      return;
    }
    setEstadoEnvio('');
    setPaso('envio');
  }

  // Selección del destino antes del pago. Al cambiarlo, se invalida
  // el comprobante anterior para evitar enviar un anticipo de otro total.
  function cambiarDestino(campo, valor) {
    if (paso !== 'carrito' || enviando) return;
    setComprobante(null);
    setEstadoEnvio('');
    setEnvio((actual) => {
      if (campo === 'departamento') {
        return { ...actual, departamento: valor, codigoMunicipio: '', ciudad: '', areaEntrega: '', direccion: '', barrio: '', complemento: '' };
      }
      if (campo === 'codigoMunicipio') {
        const municipio = obtenerMunicipio(actual.departamento, valor);
        return {
          ...actual, codigoMunicipio: municipio?.codigo ?? '', ciudad: municipio?.nombre ?? '',
          areaEntrega: municipio?.areaNoMunicipalizada ? 'rural' : '',
          direccion: '', barrio: '', complemento: '',
        };
      }
      if (campo === 'areaEntrega') {
        const municipio = obtenerMunicipio(actual.departamento, actual.codigoMunicipio);
        return { ...actual, areaEntrega: municipio?.areaNoMunicipalizada ? 'rural' : valor, barrio: '' };
      }
      return actual;
    });
  }

  function cambiarEnvio(campo, valor) {
    setEnvio((actual) => ({ ...actual, [campo]: valor }));
  }

  // Devuelve un mensaje de error, o '' si todo está completo
  function validarEnvio() {
    if (!envio.nombre.trim()) return 'Escribe tus nombres y apellidos.';
    if (!envio.documento.trim()) return 'Escribe tu número de documento.';
    if (envio.celular.replace(/\D/g, '').length < 10)
      return 'Escribe un número de celular válido (10 dígitos).';
    if (!/^\S+@\S+\.\S+$/.test(envio.correo.trim()))
      return 'Escribe un correo electrónico válido.';
    if (!resultadoEnvio) return 'Confirma el destino de tu pedido.';
    if (!MODO_DEMO && !carritoTieneCotizacion && !comprobante) return 'Adjunta el comprobante del anticipo.';
    if (!envio.direccion.trim()) return 'Escribe tu dirección.';
    if (!envio.barrio.trim()) return envio.areaEntrega === 'rural'
      ? 'Escribe el nombre de la vereda, finca o sector.'
      : 'Escribe tu barrio.';
    return '';
  }

  // TEXTO DEL PEDIDO (se usa para WhatsApp)
  // fotosPorProducto: enlaces de las fotos ya subidas, por producto
  function construirDetalle(fotosPorProducto = {}) {
    return carrito
      .map((p, i) => {
        const lineas = [
          `${i + 1}. *${p.nombreTipo}*${p.subcategoria ? ` · ${p.subcategoria}` : ''}`,
          `   • ${p.medida} · ${p.cantidad} ${unidadTexto(p.tipo, p.subcategoria, p.cantidad)}: ${
            p.precioFigura === null ? 'por cotizar' : dinero(p.precioFigura)
          }`,
          `   • ${p.base ? 'Con base circular negra' : 'Sin base'}`,
          `   • Sellado: ${p.sellado}`,
        ];

        if (p.conMascota) {
          lineas.push(`   • 🐾 Con mascotica adicional: ${dinero(p.precioMascota)}`);
        }

        if (p.figuraLlavero) {
          lineas.push(
            `   • Figura convertida en llavero (herraje ${p.herrajeFigura.toLowerCase()}, ${p.formaFigura.toLowerCase()}): incluido`
          );
        }

        p.llaveros.forEach((l, n) => {
          lineas.push(
            `   • Llavero accesorio ${n + 1} "${l.nombre}" (cordón ${l.cordon}, cinta ${l.cinta}, letras ${l.letras.toLowerCase()}, herraje ${l.herraje.toLowerCase()}${
              l.forma ? `, ${l.forma.toLowerCase()}` : ''
            }): ${dinero(PRECIO_LLAVERO_ACCESORIO)}`
          );
        });

        if (p.esRegalo) {
          lineas.push(`   • 🎁 Regalo para: ${p.regaloPara}`);
          lineas.push(`   • Mensaje: "${p.regaloMensaje}"`);
        }

        if (p.descripcion) lineas.push(`   • Detalles: ${p.descripcion}`);

        const urls = fotosPorProducto[p.id] || [];
        if (urls.length) {
          lineas.push(`   • Fotos de referencia:`);
          urls.forEach((url) => lineas.push(`     ${url}`));
        } else if (p.fotos.length) {
          lineas.push(`   • ${p.fotos.length} foto(s) de referencia (las envío por aquí)`);
        }

        return lineas.join('\n');
      })
      .join('\n\n');
  }

  function construirMensaje(fotosPorProducto = {}, comprobanteUrl = '', idPedido = '') {
    // Líneas del descuento (solo si hay código aplicado)
    const bloqueDescuento = valorDescuento>0
      ? [
          `🏷️ *Subtotal productos:* ${dinero(totalConocido)}`,
          vol.usa?`Descuento por cantidad (-${vol.porcentaje} %): -${dinero(valorDescuento)}`:`🎟️ *Código ${CODIGO_DESCUENTO.trim().toUpperCase()} (-${PORCENTAJE_DESCUENTO} %):* -${dinero(valorDescuento)}`,
        ]
      : [`🏷️ *Subtotal productos:* ${dinero(totalConocido)}`];

    const bloqueEnvio = [
      `📦 *Envío (zona ${resultadoEnvio.zona} · ${resultadoEnvio.nombre}):* ${costoEnvio === 0 ? 'Gratis' : dinero(costoEnvio)}${carritoTieneCotizacion ? ' (provisional)' : ''}`,
    ];
    const bloqueTotal = carritoTieneCotizacion
      ? `💰 *Valores conocidos:* ${dinero(totalFinal)}\n   _(hay figuras por cotizar: me confirman el valor)_`
      : `💰 *Total:* ${dinero(totalFinal)}\n💳 *Anticipo (50 %):* ${dinero(anticipo)}\n💳 *Saldo restante:* ${dinero(saldo)}`;

    // Fecha en la que el cliente necesita el pedido (solo si la eligió)
    let bloqueFecha = [];
    if (fechaFinal) {
      if (esTentativa && fechaSegura) {
        bloqueFecha = [
          `📅 *Lo necesito para:* ${textoFecha(deClave(fechaFinal))} _(fecha tentativa, sin garantía)_`,
          `⏳ *Fecha segura:* ${textoFecha(fechaSegura)}`,
        ];
      } else {
        bloqueFecha = [`📅 *Lo necesito para:* ${textoFecha(deClave(fechaFinal))}`];
      }
    }

    return [
      '✨ *AJÁ STUDIO* ✨',
      `🧾 *Pedido ${idPedido}*`,
      '',
      '¡Hola! 👋 Acabo de hacer mi pedido en la página y quiero confirmarlo:',
      '',
      '🎁 *MI PEDIDO*',
      construirDetalle(fotosPorProducto),
      '',
      '──────────────',
      ...bloqueDescuento,
      ...bloqueEnvio,
      bloqueTotal,
      ...bloqueFecha,
      '✅ Estoy consciente de la fecha de entrega',
      comprobanteUrl
        ? `🧾 *Comprobante:* ${comprobanteUrl}`
        : '🧾 *Comprobante:* lo envío por aquí',
      '',
      '📦 *DATOS DE ENVÍO*',
      `👤 ${envio.nombre}`,
      `📱 ${envio.celular}`,
      `📍 ${envio.ciudad}, ${envio.departamento} · ${envio.areaEntrega === 'rural' ? 'Rural / vereda' : 'Casco urbano'}`,
      `🏠 ${envio.direccion}${envio.complemento ? ' · ' + envio.complemento : ''} · ${envio.barrio}`,
      '',
      '¡Gracias! Quedo pendiente 💛',
    ].join('\n');
  }

  // ENVIAR PEDIDO: sube comprobante y fotos, guarda todo en
  // Google Sheets y deja listo el botón para completar en WhatsApp
  async function enviarPedido() {
    if (MODO_PRIVADO || !MODO_DEMO) return;
    if (enviando) return;
    setEstadoEnvio('');

    const error = validarEnvio();
    if (error) {
      setEstadoEnvio(error);
      return;
    }

    if (MODO_DEMO) {
      setNumeroPedido('AJA-DEMO');
      setEstadoEnvio('Pedido simulado. No se enviaron datos ni se efectuó un pago.');
      setPaso('listo');
      return;
    }
    setEnviando(true);

    // Número único del pedido (el mismo en la hoja y en WhatsApp)
    const idPedido = crearIdPedido();

    // 1. Comprobante de pago (si falla, no seguimos para no perder el pago)
    let comprobanteUrl = '';
    if (comprobante) {
      setEstadoEnvio('Subiendo tu comprobante, no cierres la página…');
      try {
        comprobanteUrl = await subirFoto(comprobante, 'aja-comprobantes');
      } catch {
        setEstadoEnvio(
          'No pudimos subir tu comprobante. Revisa tu conexión e inténtalo de nuevo.'
        );
        setEnviando(false);
        return;
      }
    }

    // 2. Fotos de referencia
    const hayFotos = carrito.some((p) => p.fotos.length > 0);
    if (hayFotos) setEstadoEnvio('Subiendo tus fotos, no cierres la página…');

    const fotosPorProducto = {};
    let fotosFallidas = 0;

    for (const producto of carrito) {
      const resultados = await Promise.allSettled(
        producto.fotos.map((foto) => subirFoto(foto))
      );

      fotosPorProducto[producto.id] = resultados
        .filter((r) => r.status === 'fulfilled')
        .map((r) => r.value);

      fotosFallidas += resultados.filter((r) => r.status === 'rejected').length;
    }

    // 3. Guardar el pedido y los datos de envío en Google Sheets
    setEstadoEnvio('Guardando tu pedido…');

    await guardarPedido({
      idPedido,
      subtotal: totalConocido,
      codigoDescuento: descuentoActivo && !vol.usa ? CODIGO_DESCUENTO.trim().toUpperCase() : '',
      porcentajeDescuento: vol.usa ? vol.porcentaje : descuentoActivo ? PORCENTAJE_DESCUENTO : 0,
      descuento: valorDescuento,
      subtotalNeto,
      costoEnvio,
      zonaEnvio: resultadoEnvio.zona,
      tipoZonaEnvio: resultadoEnvio.nombre,
      envioGratis: costoEnvio === 0,
      total: totalFinal,
      anticipo: carritoTieneCotizacion ? null : anticipo,
      saldo: carritoTieneCotizacion ? null : saldo,
      porCotizar: carritoTieneCotizacion,
      comprobante: comprobanteUrl,
      // Fecha en que el cliente necesita el pedido (vacía si no eligió)
      fechaDeseada: fechaFinal,
      // true si la fecha es anterior al plazo o cae en día no hábil (sin garantía)
      fechaTentativa: esTentativa,
      // Fecha segura de entrega (próximo día hábil disponible)
      primeraFechaPosible: fechaSegura ? aClave(fechaSegura) : '',
      envio: {
        nombre: envio.nombre.trim(),
        tipoDocumento: envio.tipoDocumento,
        documento: envio.documento.trim(),
        celular: envio.celular.trim(),
        correo: envio.correo.trim(),
        ciudad: envio.ciudad.trim(),
        departamento: envio.departamento,
        codigoMunicipio: envio.codigoMunicipio,
        areaEntrega: envio.areaEntrega,
        zonaEnvio: resultadoEnvio.zona,
        costoEnvio,
        tipoDireccion: envio.tipoDireccion,
        direccion: envio.direccion.trim(),
        complemento: envio.complemento.trim(),
        barrio: envio.barrio.trim(),
      },
      productos: carrito.map((p) => ({
        linea: p.nombreTipo,
        estilo: p.subcategoria,
        medida: p.medida,
        cantidad: p.cantidad,
        precioFigura: p.precioFigura,
        base: p.base,
        sellado: p.sellado,
        // Mascotica adicional (si la pidieron) y lo que cuesta
        mascotaAdicional: p.conMascota ? { precio: p.precioMascota } : null,
        figuraLlavero: p.figuraLlavero
          ? { herraje: p.herrajeFigura, forma: p.formaFigura, precio: p.precioFiguraLlavero }
          : null,
        descripcion: p.descripcion,
        esRegalo: p.esRegalo,
        regaloPara: p.regaloPara,
        regaloMensaje: p.regaloMensaje,
        llaveros: p.llaveros.map((l) => ({
          nombre: l.nombre,
          cordon: l.cordon,
          cinta: l.cinta,
          letras: l.letras,
          herraje: l.herraje,
          forma: l.forma,
        })),
        fotos: fotosPorProducto[p.id] || [],
      })),
    });

    // 4. Dejar listo el enlace de WhatsApp
    setNumeroPedido(idPedido);
    setUrlWhatsapp(
      `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
        construirMensaje(fotosPorProducto, comprobanteUrl, idPedido)
      )}`
    );

    setEnviando(false);
    setEstadoEnvio(
      fotosFallidas > 0
        ? `Algunas fotos (${fotosFallidas}) no se pudieron subir. Adjúntalas en WhatsApp al completar tu pedido.`
        : ''
    );
    setPaso('listo');
  }

  function abrirWhatsapp() {
    if (MODO_DEMO) { setEstadoEnvio('WhatsApp simulado. No se abrió ningún chat.'); return; }
    const ventana = window.open(urlWhatsapp, '_blank');
    if (!ventana) window.location.href = urlWhatsapp;
  }

  function hacerOtroPedido() {
    setCarrito([]);
    setGuardarLocal(false);
    setNotaGuardado('');
    setEtapa(0);
    setComprobante(null);
    setEnvio(ENVIO_VACIO);
    setUrlWhatsapp('');
    setNumeroPedido('');
    setEstadoEnvio('');
    setMensaje('');
    setCodigoEscrito('');
    setDescuentoActivo(false);
    setMensajeCodigo('');
    setFechaEntrega('');
    setAceptaFecha(false);
    setErrorFecha('');
    setPaso('carrito');
  }

  const indicePaso = { pago: 0, envio: 1, listo: 2 }[paso];

  // Bloqueos de la figura-llavero
  const figuraLlaveroBloqueada = conBase || tamanoGrande;

  return (
    <section className="cotizador-section" id="cotizador">

      {/* INTRODUCCIÓN */}
      <div className="cotizador-intro">
        <span className="eyebrow">CREA ALGO MUY TUYO</span>

        <h2>Tu idea, pieza por pieza.</h2>

        <p>
          Elige tu figura, cuéntanos cómo la imaginas y agrega
          los detalles que la harán especial.
        </p>
      </div>

      <div className={'cotizador-layout'+(['solicitud_publica','solicitud_web'].includes(paso)?' checkout-activo':'')}>

        {/* FORMULARIO */}
        <div className="cotizador-form" id="aj-wizard" style={{scrollMarginTop: '110px'}}>
          <nav className="aj-wizard-nav" aria-label="Etapas de personalización">
            {ETAPAS.map((titulo,i)=><button type="button" key={titulo}
              aria-current={etapa===i?'step':undefined} disabled={i>etapa}
              className={i<etapa?'done':''} onClick={()=>moverEtapa(i)}>
              <span>{i<etapa?'✓':i+1}</span>{titulo}
            </button>)}
          </nav>
          <div className="aj-wizard-panel" hidden={etapa!==0}>
          {/* PASO 1 */}
          <div className="cotizador-paso">
            <span className="cotizador-numero">01</span>

            <div>
              <h3>¿Qué figura quieres?</h3>
              <p>Selecciona el tipo de figura que quieres pedir.</p>
            </div>
          </div>

          <div className="cotizador-campos">

            <div className="campo-completo sin-margen">
              Tipo de figura
              <div className="aj-wizard-photo-grid" role="radiogroup" aria-label="Tipo de figura">
                {[['personas','Persona','estilo-individual.webp'],['mascotas','Mascota','estilo-gorditos.webp'],['personalizada','Creación especial','personalizado-nuevo.webp']].map(([valor,titulo,foto])=>
                  <button className="aj-wizard-photo" type="button" key={valor} role="radio" aria-checked={tipo===valor} onClick={()=>cambiarTipo(valor)}>
                    <img src={imagenUrl(foto)} alt="" loading="lazy"/><strong>{titulo}</strong>
                  </button>)}
              </div>
            </div>

            {tipo !== 'personalizada' && (
              <div className="campo-completo">
                {tipo==='personas'?'¿Individual o parejitas?':'Estilo de tu mascota'}
                <div className="aj-wizard-photo-grid" role="radiogroup" aria-label="Estilo de figura">
                  {(tipo==='personas' ? [['Individual','estilo-individual.webp'],['Parejitas','estilo-parejitas.webp']] :
                   [['Bonitos y Gorditos','estilo-gorditos.webp'],['Realistas','estilo-realistas.webp'],['Cabezoncitos','estilo-cabezoncitos.webp']]).map(([opcion,foto])=>
                    <button className="aj-wizard-photo" type="button" key={opcion} role="radio" aria-checked={subcategoria===opcion} onClick={()=>cambiarSubcategoria(opcion)}>
                      <img src={imagenUrl(foto)} alt="" loading="lazy"/><strong>{opcion}</strong>
                    </button>)}
                </div>
              </div>
            )}

            {tipo==='personas'&&subcategoria==='Parejitas'&&<div className="aj-encargo-especial"><strong>Dos personas, una sola pieza</strong><p>Las dos van siempre unidas en la pose elegida. Como llavero comparten una argolla y, si eliges base, van juntas sobre la misma base. Para recibirlas separadas, elige Individual y dos unidades.</p></div>}
            {tipo==='personas'&&cm===12&&<p className="flujo-nota">Talla L · 12 cm. Solo decorativa. El llavero admite hasta 9 cm.</p>}
            {tipo==='personalizada'&&<div className="aj-encargo-especial">
              <strong>Una composición unida por cada diseño</strong>
              <p>La cantidad indica cuántas personas van juntas en una pieza. Para piezas separadas, agrega cada diseño al carrito por separado.</p>
              <a href="https://wa.me/573202651103?text=Hola%2C%20Aj%C3%A1%20Studio.%20Quiero%20cotizar%20una%20creaci%C3%B3n%20diferente." target="_blank" rel="noopener noreferrer">Quiero algo diferente · WhatsApp ↗</a>
            </div>}

            {/* TAMAÑO */}
            {tipo === 'personas' ? (
              // Personas: tallas S, M y L
              <label>
                Talla

                <select
                  value={medida}
                  onChange={(e) => setMedida(e.target.value)}
                >
                  {TALLAS_PERSONA.map((t) => (
                    <option key={t.letra} value={String(t.cm)}>
                      Talla {t.letra} · {t.cm} cm ·{' '}
                      {dinero(
                        calcularPrecioFigura({
                          tipo,
                          cm: t.cm,
                          cantidad: 1,
                          subcategoria,
                        })
                      )}
                    </option>
                  ))}
                </select>
              </label>
            ) : medidaLibre ? (
              // Personalizados y mascotas realistas: cm libres
              <>
                <label>
                  Tamaño de la figura

                  <select
                    value={medida}
                    onChange={(e) => setMedida(e.target.value)}
                  >
                    {medidasRapidas(tipo).map((m) => (
                      <option key={m} value={m}>
                        {m} cm ·{' '}
                        {dinero(
                          calcularPrecioFigura({
                            tipo,
                            cm: Number(m),
                            cantidad: 1,
                            subcategoria,
                          })
                        )}
                      </option>
                    ))}
                    <option value="otra">Otro tamaño</option>
                  </select>
                </label>

                {medida === 'otra' && (
                  <label>
                    ¿Cuántos centímetros?

                    <input
                      type="number"
                      min={CM_MIN}
                      max={CM_MAX}
                      step="0.5"
                      value={otraMedida}
                      onChange={(e) => setOtraMedida(e.target.value)}
                      placeholder="Ej. 10.5"
                    />
                  </label>
                )}
              </>
            ) : (
              <label>
                Talla

                <div className="talla-unica">
                  Talla única · {MASCOTAS_FIJAS[subcategoria].cm} cm
                </div>
              </label>
            )}

            <label>
              {tipo === 'personas' && subcategoria === 'Parejitas'
                ? 'Cantidad de parejitas'
                : tipo==='personalizada'?'Personas en la misma pieza':'Cantidad de figuras'}

              <select
                value={cantidad}
                onChange={(e) => setCantidad(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} {unidadTexto(tipo, subcategoria, n)}{tipo==='personas'&&subcategoria==='Parejitas'?' · '+(2*n)+' personas':''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* MASCOTICA ADICIONAL (solo Individual y Parejitas) */}
          {puedeMascota && (
            <label className="incluye-base">
              <input
                type="checkbox"
                checked={conMascota}
                onChange={(e) => setConMascota(e.target.checked)}
              />

              <div>
                <strong>
                  🐾 Quiero agregar un peludito a{' '}
                  {subcategoria === 'Parejitas' ? 'mi parejita' : 'mi figura'}
                </strong>
                <p>
                  {cmValido
                    ? `Suma ${dinero(precioMascotaUnidad)} por cada ${
                        subcategoria === 'Parejitas' ? 'pareja' : 'figura'
                      } (talla ${
                        TALLAS_PERSONA.find((t) => t.cm === cm)?.letra ?? ''
                      }, ${cm} cm). Recuerda adjuntar también la foto del peludito.`
                    : 'El valor depende de la talla que elijas.'}
                </p>
              </div>
            </label>
          )}

          {/* PRECIO DE LA FIGURA */}
          <div className="precio-figura">
            <span>Valor de {cantidad === 1 ? 'la' : 'las'} {unidad}</span>
            {precioFigura === null ? (
              <strong className="por-cotizar">Por cotizar</strong>
            ) : (
              <strong>{dinero(precioFigura)}</strong>
            )}
          </div>

          <p className="tabla-precios">
            {tipo === 'personas' && subcategoria === 'Parejitas' &&
              `Parejita talla S (${TALLAS_PERSONA[0].cm} cm): ${dinero(precioPareja(TALLAS_PERSONA[0].cm))} · talla M (${TALLAS_PERSONA[1].cm} cm): ${dinero(precioPareja(TALLAS_PERSONA[1].cm))} · talla L (12 cm): ${dinero(precioPareja(12))}. ¿Quieres otro tamaño? Cotízalo en Personalizados. `}
            {tipo === 'personas' && subcategoria === 'Individual' &&
              `Talla S (${TALLAS_PERSONA[0].cm} cm): ${dinero(precioIndividual(TALLAS_PERSONA[0].cm))} · talla M (${TALLAS_PERSONA[1].cm} cm): ${dinero(precioIndividual(TALLAS_PERSONA[1].cm))} · talla L (12 cm): ${dinero(precioIndividual(12))}. ¿Quieres otro tamaño? Cotízalo en Personalizados. `}
            {tipo === 'mascotas' && subcategoria === 'Realistas' &&
              `Realista de 5 cm: ${dinero(precioIndividual(5))} · de 6.5 cm: ${dinero(precioIndividual(6.5))}. El precio se ajusta según el tamaño. `}
            {tipo === 'personalizada' &&
              `12 cm: 1 figura ${dinero(precioCreacion(12, 1))} · 2 figuras ${dinero(precioCreacion(12, 2))}. El precio se ajusta según el tamaño. `}
            Envío calculado según tu destino · Producción: {tiempoEntrega(tipo, subcategoria)}.
          </p>

          {((medidaLibre || tipo==='personas') ? cmValido : Boolean(MASCOTAS_FIJAS[subcategoria])) && (
            <><div className="aj-size-visual" role="img" aria-label="Comparación ilustrativa con un celular de 15 cm">
              <div className="mini-measure"><div className="aj-mini-bar" style={{height:`${((medidaLibre || tipo==='personas')?cm:MASCOTAS_FIJAS[subcategoria].cm)*4}px`}}/><span>{(medidaLibre || tipo==='personas')?cm:MASCOTAS_FIJAS[subcategoria].cm} cm</span></div>
              <div className="phone-measure"><div className="aj-phone-bar" style={{height:'60px'}}/><span>Celular · 15 cm</span></div>
            </div><p className="aj-size-caption">Comparación ilustrativa de altura, no a escala real.</p></>
          )}
          </div>
          <div className="aj-wizard-panel" hidden={etapa!==1}>
            <div className="cotizador-paso"><span className="cotizador-numero">02</span><div><h3>Los pequeños detalles</h3><p>Elige el acabado, el sellado y la base de tu figura.</p></div></div>
          {/* FIGURITA CONVERTIDA EN LLAVERO: hay que elegir Sí o No */}
          <div className="campo-completo figura-llavero">
            ¿Quieres que tu figurita sea un llavero? *

            <div
              className="estilo-opciones"
              role="radiogroup"
              aria-label="¿Quieres que tu figurita sea un llavero?"
            >
              {[
                { texto: 'Sí', valor: 'si' },
                { texto: 'No', valor: 'no' },
              ].map((op) => (
                <button
                  type="button"
                  key={op.valor}
                  role="radio"
                  aria-checked={decisionFiguraLlavero === op.valor}
                  disabled={op.valor === 'si' && figuraLlaveroBloqueada}
                  className={`estilo-chip ${decisionFiguraLlavero === op.valor ? 'activo' : ''}`}
                  onClick={() => elegirFiguraLlavero(op.valor)}
                >
                  {op.texto}
                </button>
              ))}
            </div>

            <small className="ayuda-campo">
              {tamanoGrande
                ? `Las figuras de más de ${LLAVERO_CM_MAX} cm no pueden ser llavero. Sí puedes agregar un llavero como accesorio adicional en el paso Accesorios.`
                : conBase
                  ? 'No se puede combinar con la base. Desmarca la base para elegir "Sí".'
                  : `Si eliges esta opción, incluye argolla y sellado en resina UV, sin base y sin costo adicional.`}
            </small>
          </div>

          {figuraLlavero && (
            <div className="figura-llavero-opciones">
              <div className="cotizador-campos">
                <label>
                  Color del herraje

                  <select
                    value={herrajeFigura}
                    onChange={(e) => setHerrajeFigura(e.target.value)}
                  >
                    <option value="Plateado">Plateado</option>
                    <option value="Dorado">Dorado</option>
                  </select>
                </label>

                <label>
                  Forma del llavero

                  <select
                    value={formaFigura}
                    onChange={(e) => setFormaFigura(e.target.value)}
                  >
                    <option value="Circular">Circular</option>
                    <option value="Corazón">Corazón</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* SELLADO DE LA FIGURA (solo figuras, no los llaveros accesorios) */}
          <div className="campo-completo sellado-figura">
            ¿Cómo quieres el sellado de tu figura? *

            <div
              className="estilo-opciones"
              role="radiogroup"
              aria-label="Sellado de la figura"
            >
              {SELLADOS.map((op) => (
                <button
                  type="button"
                  key={op}
                  role="radio"
                  aria-checked={selladoFinal === op}
                  disabled={figuraLlavero && op !== 'Resina UV'}
                  className={`estilo-chip ${selladoFinal === op ? 'activo' : ''}`}
                  onClick={() => setSellado(op)}
                >
                  {op}
                </button>
              ))}
            </div>

            <small className="ayuda-campo">
              <strong>Resina UV:</strong> deja una capa más gruesa y brillante.
            </small>
            <small className="ayuda-campo">
              <strong>Laca mate:</strong> deja un acabado mate, con una capa más
              delgada.
            </small>
            <small className="ayuda-campo">
              {figuraLlavero
                ? 'Como tu figura será llavero, se sella siempre con resina UV. '
                : ''}
              Las dos opciones tienen el mismo precio.
            </small>
          </div>

          {/* BASE OPCIONAL */}
          <label className={`incluye-base ${figuraLlavero ? 'bloqueada' : ''}`}>
            <input
              type="checkbox"
              checked={conBase}
              disabled={figuraLlavero}
              onChange={(e) => setConBase(e.target.checked)}
            />

            <div>
              <strong>Quiero la base circular negra</strong>
              <p>
                {figuraLlavero
                  ? 'No se puede combinar con la figurita como llavero. Desmarca esa opción para elegir la base.'
                  : 'Es opcional y no tiene costo adicional.'}
              </p>
            </div>
          </label>

          </div>
          <div className="aj-wizard-panel" hidden={etapa!==2}>
          {/* PASO 3: LLAVEROS ACCESORIOS */}
          <div className="cotizador-paso">
            <span className="cotizador-numero">03</span>

            <div>
              <h3>Agrega llaveros</h3>
              <p>Puedes agregar varios, cada uno con su propio nombre.</p>
            </div>
          </div>

          {/* FOTO DE EJEMPLO DEL LLAVERO */}
          <figure className="llavero-ejemplo">
            <img
              src={imagenUrl('llavero-ejemplo.webp')}
              alt="Ejemplo de un llavero de Ajá Studio"
              loading="lazy"
              onError={(e) => {
                e.currentTarget.closest('figure').style.display = 'none';
              }}
            />
            <figcaption>
              Así es tu llavero: cordón y cinta de los colores que elijas,
              con tu nombre en letras.
            </figcaption>
          </figure>

          <div className="campo-completo sin-margen">
            ¿Quieres agregar llaveros personalizados? *

            <div
              className="estilo-opciones"
              role="radiogroup"
              aria-label="¿Quieres agregar llaveros personalizados?"
            >
              {[
                { texto: 'Sí', valor: 'si' },
                { texto: 'No', valor: 'no' },
              ].map((op) => (
                <button
                  type="button"
                  key={op.valor}
                  role="radio"
                  aria-checked={respLlaveros === op.valor}
                  className={`estilo-chip ${respLlaveros === op.valor ? 'activo' : ''}`}
                  onClick={() => elegirLlaveros(op.valor)}
                >
                  {op.texto}
                </button>
              ))}
            </div>

            <small className="ayuda-campo">
              {dinero(PRECIO_LLAVERO_ACCESORIO)} cada llavero · es un accesorio adicional
            </small>
          </div>

          {/* ADVERTENCIA: base + llavero accesorio */}
          {conBase && conLlavero && (
            <p className="advertencia-llavero" role="alert">
              ⚠ El llavero será un accesorio adicional y no hará parte de la figurita.
            </p>
          )}

          {/* AVISO: figura grande + llavero accesorio */}
          {tamanoGrande && conLlavero && (
            <p className="advertencia-llavero" role="alert">
              ⚠ Como tu figura mide más de {LLAVERO_CM_MAX} cm, el llavero será un accesorio adicional y no hará parte de la figurita.
            </p>
          )}

          {conLlavero && (
            <div className="llaveros-lista">
              {llaveros.map((llavero, indice) => (
                <div className="llavero-item" key={llavero.id}>
                  <div className="llavero-cabecera">
                    <strong>Llavero {indice + 1}</strong>

                    <span>
                      {dinero(PRECIO_LLAVERO_ACCESORIO)}
                      <button
                        type="button"
                        onClick={() => quitarLlavero(llavero.id)}
                      >
                        Quitar
                      </button>
                    </span>
                  </div>

                  <div className="cotizador-campos">
                    <label className="campo-completo sin-margen">
                      Nombre para las letras

                      <input
                        type="text"
                        value={llavero.nombre}
                        onChange={(e) =>
                          cambiarLlavero(llavero.id, 'nombre', e.target.value)
                        }
                        placeholder="Escribe el nombre"
                        maxLength={20}
                      />
                    </label>

                    <label>
                      Color del herraje

                      <select
                        value={llavero.herraje}
                        onChange={(e) =>
                          cambiarLlavero(llavero.id, 'herraje', e.target.value)
                        }
                      >
                        <option value="Plateado">Plateado</option>
                        <option value="Dorado">Dorado</option>
                      </select>
                    </label>

                    {/* FORMA SOLO PARA MASCOTAS */}
                    {tipo === 'mascotas' && (
                      <label>
                        Forma del llavero

                        <select
                          value={llavero.forma}
                          onChange={(e) =>
                            cambiarLlavero(llavero.id, 'forma', e.target.value)
                          }
                        >
                          <option value="Circular">Circular</option>
                          <option value="Corazón">Corazón</option>
                        </select>
                      </label>
                    )}

                    {/* MOSTRARIOS: cada llavero lleva cordón Y cinta */}
                    <div className="campo-completo sin-margen">
                      Color del cordón ({CORDONES.length} colores)

                      <Mostrario
                        nombre="Color del cordón"
                        opciones={CORDONES}
                        valor={llavero.cordon}
                        onElegir={(cordon) =>
                          cambiarLlavero(llavero.id, 'cordon', cordon)
                        }
                      />
                    </div>

                    <div className="campo-completo sin-margen">
                      Color de la cinta ({CINTAS.length} colores)

                      <Mostrario
                        nombre="Color de la cinta"
                        opciones={CINTAS}
                        valor={llavero.cinta}
                        onElegir={(cinta) =>
                          cambiarLlavero(llavero.id, 'cinta', cinta)
                        }
                      />
                    </div>

                    <div className="campo-completo sin-margen">
                      Acabado de las letras

                      <Mostrario
                        nombre="Acabado de las letras"
                        opciones={LETRAS}
                        valor={llavero.letras}
                        onElegir={(letras) =>
                          cambiarLlavero(llavero.id, 'letras', letras)
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                className="llavero-agregar"
                onClick={agregarLlavero}
              >
                + Agregar otro llavero
              </button>

              <p className="nota-campo">
                Cada llavero lleva cordón y cinta: elige el color de cada uno
                en el mostrario, el acabado de las letras y el color del
                herraje (plateado o dorado). Las letras pasteles vienen en
                colores verde, amarillo, azul, rosa y morado pastel, entre otros.
              </p>
            </div>
          )}

          </div>
          <div className="aj-wizard-panel" hidden={etapa!==3}>
          {/* PASO 4: FOTOGRAFÍAS */}
          <div className="cotizador-paso">
            <span className="cotizador-numero">04</span>

            <div>
              <h3>Cuéntanos tu idea</h3>
              <p>Agrega fotografías y detalles para crear tu figura.</p>
            </div>
          </div>

          {CHECKOUT_PRUEBA?<p className="pedido-estado">Prueba de precios: no adjuntes fotos reales. La referencia se omitirá en esta simulación.</p>:<label className="campo-completo">
            Fotografías de referencia *

            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const nuevas=Array.from(e.target.files || []).filter(f=>f.type.startsWith('image/'));
                setFotos(actual=>[...actual,...nuevas.filter(f=>!actual.some(g=>g.name===f.name&&g.size===f.size&&g.lastModified===f.lastModified))]);
                e.target.value='';
              }}
            />

            <small className="ayuda-campo">
              {mascotaActiva
                ? 'Obligatorio: agrega al menos una. Incluye también la foto de tu mascotica. Puedes seleccionar varias.'
                : 'Obligatorio: agrega al menos una. Puedes seleccionar varias.'}
            </small>
          </label>}

          {fotos.length > 0 && <div className="aj-photo-preview">
            {fotos.map((foto,i)=><FotoReferencia key={foto.name+'-'+i} foto={foto} onQuitar={()=>setFotos(a=>a.filter((_,j)=>i!==j))}/>)}
          </div>}

          <label className="campo-completo">
            Detalles o instrucciones especiales

            <textarea
              rows="4"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Cuéntanos cómo imaginas tu figura..."
            />
          </label>

          {/* ¿ES UN REGALO? */}
          <div className="campo-completo">
            ¿Es un regalo? 🎁

            <div className="estilo-opciones" role="radiogroup" aria-label="¿Es un regalo?">
              {[
                { texto: 'Sí', valor: true },
                { texto: 'No', valor: false },
              ].map((op) => (
                <button
                  type="button"
                  key={op.texto}
                  role="radio"
                  aria-checked={esRegalo === op.valor}
                  className={`estilo-chip ${esRegalo === op.valor ? 'activo' : ''}`}
                  onClick={() => setEsRegalo(op.valor)}
                >
                  {op.texto}
                </button>
              ))}
            </div>
          </div>

          {esRegalo && (
            <div className="regalo-campos">
              <label>
                ¿Para quién es?
                <input
                  type="text"
                  value={regaloPara}
                  onChange={(e) => setRegaloPara(e.target.value)}
                  placeholder="Nombre de quien lo recibe"
                  maxLength={40}
                />
              </label>

              <label>
                Mensaje especial
                <textarea
                  rows="2"
                  value={regaloMensaje}
                  onChange={(e) =>
                    setRegaloMensaje(e.target.value.slice(0, MENSAJE_MAX))
                  }
                  placeholder="Escribe unas palabras para esa persona"
                  maxLength={MENSAJE_MAX}
                />
                <small className="contador-mensaje">
                  {regaloMensaje.length}/{MENSAJE_MAX} caracteres
                </small>
              </label>

              <p className="nota-campo">
                📅 Cuando agregues la figura al carrito, podrás elegir en el
                calendario la fecha en que la necesitas.
              </p>
            </div>
          )}

          {/* RESUMEN DE ESTE PRODUCTO */}
          <div className="resumen-producto">
            <div>
              <span>
                {cantidad} {unidad}
              </span>
              <span>
                {precioFigura === null ? 'Por cotizar' : dinero(precioFigura)}
              </span>
            </div>

            {mascotaActiva && (
              <div>
                <span>
                  🐾 Mascotica × {cantidad}
                </span>
                <span>{dinero(precioMascota)}</span>
              </div>
            )}

            {figuraLlavero && (
              <div>
                <span>Figura como llavero × {cantidad}</span>
                <span>Incluido</span>
              </div>
            )}

            {conLlavero && llaveros.length > 0 && (
              <div>
                <span>
                  {llaveros.length} {llaveros.length === 1 ? 'llavero' : 'llaveros'} ×{' '}
                  {dinero(PRECIO_LLAVERO_ACCESORIO)}
                </span>
                <span>{dinero(precioLlaveros)}</span>
              </div>
            )}

            <div className="resumen-total">
              <span>Total de este producto</span>
              <strong>
                {totalProducto === null
                  ? extras > 0
                    ? `${dinero(extras)} + figura por cotizar`
                    : 'Por cotizar'
                  : dinero(totalProducto)}
              </strong>
            </div>
          </div>

          </div>
          <div className="aj-live-total" aria-live="polite">
            <div>Tu mini a medida<small>Los envíos se calculan en el carrito</small></div>
            <strong>{totalProducto===null?'Por cotizar':dinero(totalProducto)}</strong>
          </div>
          {mensaje && <p className="cotizador-mensaje" role="status">{mensaje}</p>}
          <div className="aj-wizard-actions">
            {etapa>0 && <button type="button" className="aj-outline" onClick={()=>moverEtapa(etapa-1)}>← Anterior</button>}
            {etapa<3 ? <button type="button" className="aj-primary" onClick={()=>moverEtapa(etapa+1)}>Continuar a {ETAPAS[etapa+1].toLowerCase()} →</button>
              : <button type="button" className="aj-primary" onClick={agregarAlCarrito} disabled={enviando||paso==='listo'||!carritoListo||((SOLICITUD_WEB||paso==='solicitud_publica')&&paso!=='carrito')}>Agregar al carrito +</button>}
          </div>
        </div>

        {/* CARRITO */}
        <aside className="carrito-panel" id="carrito-panel">

          <span className="eyebrow">TU PEDIDO</span>

          <h3>Mi carrito <span>({carrito.length})</span></h3>
          {carrito.length>0&&paso==='carrito'&&<div className="aj-encargo-especial"><strong>{vol.piezas} {vol.piezas===1?'pieza independiente':'piezas independientes'}</strong>
          <p>{tarifasVol.tasas.map((t,i)=>(i+2)+(i===3?'+':'')+' piezas · '+t+' %').join('  /  ')}</p>
          {vol.siguiente&&!descuentoActivo&&<p>Agrega {vol.siguiente.faltan} {vol.siguiente.faltan===1?'pieza más':'piezas más'} para obtener el {vol.siguiente.tasa} %.</p>}
          <small>Aplica al precio de las figuras. Accesorios, peluditos adicionales y envío quedan aparte. Si tienes código, aplicamos el mayor descuento. El descuento por cantidad conserva tu beneficio de envío.</small>
          {tarifasVol.error&&<p role="alert">Porcentajes estimados. Revisa el total verificado antes de pagar.</p>}</div>}
          {fichasCarrito&&<p className="flujo-nota">Para tus tarjetas · {resumenFichas(fichasCarrito.miembros)}</p>}
          {paso==='carrito'&&carrito.some(p=>p.tipo==='personalizada')&&tipo!=='mascotas'&&etapa===0&&<button type="button" className="aj-outline" onClick={()=>{cambiarTipo('mascotas');setCantidad(1);moverEtapa(0)}}>Cotizar un peludito aparte para este pedido</button>}
          {!carritoListo && <p role="status">Recuperando carrito guardado…</p>}
          {carrito.length>0 && paso==='carrito' && !MODO_DEMO && !MODO_PRIVADO && <div className="aj-saved-cart">
            <label><input type="checkbox" checked={guardarLocal} onChange={e=>{setGuardarLocal(e.target.checked);setNotaGuardado(''); if(!e.target.checked)borrarCarrito().catch(()=>{});}}/><span>Guardar carrito 7 días en este dispositivo (incluye fotos, no datos de envío).</span></label>
            {notaGuardado&&<small role="status">{notaGuardado}</small>}
          </div>}

          {carrito.length === 0 ? (
            <p className="carrito-vacio">
              Todavía no has agregado figuras.
              Configura la primera y aparecerá aquí.
            </p>
          ) : (
            <div className="carrito-lista">

              {carrito.map((producto) => (
                <article className="carrito-item" key={producto.id}>

                  <div className="carrito-item-cabecera">
                    <strong>
                      {producto.nombreTipo}{producto.subcategoria?' · '+producto.subcategoria:''}
                    </strong>

                    {paso !== 'listo' && (
                      <button
                        type="button"
                        onClick={() => eliminarDelCarrito(producto.id)}
                        disabled={enviando||((SOLICITUD_WEB||paso==='solicitud_publica')&&paso!=='carrito')}
                        aria-label="Eliminar producto"
                      >
                        Quitar
                      </button>
                    )}
                  </div>

                  {producto.subcategoria==='Parejitas'&&<small>{producto.cantidad*2} personas · {producto.cantidad} {producto.cantidad===1?'pareja unida':'parejas unidas'} · {producto.figuraLlavero?'una argolla por pareja':producto.base?'una base por pareja':'sin base'}</small>}
                  <div className="carrito-linea carrito-item-resumen">
                    <span>{producto.medida} · {producto.cantidad} {unidadTexto(producto.tipo, producto.subcategoria, producto.cantidad)}</span>
                    <strong>{producto.precioFigura===null?'Por cotizar':dinero(producto.precioFigura+producto.precioMascota+producto.precioLlaveros+producto.precioFiguraLlavero)}</strong>
                  </div>
                  <details className="carrito-plegable carrito-item-detalles"><summary>Ver detalles</summary>
                  <div className="carrito-linea">
                    <span>
                      {producto.medida} · {producto.cantidad}{' '}
                      {unidadTexto(producto.tipo, producto.subcategoria, producto.cantidad)}
                    </span>
                    <span>
                      {producto.precioFigura === null
                        ? 'Por cotizar'
                        : dinero(producto.precioFigura)}
                    </span>
                  </div>

                  {producto.conMascota && (
                    <div className="carrito-linea">
                      <span>
                        🐾 Mascotica adicional
                        {producto.cantidad > 1 ? ` × ${producto.cantidad}` : ''}
                      </span>
                      <span>{dinero(producto.precioMascota)}</span>
                    </div>
                  )}

                  {producto.figuraLlavero && (
                    <div className="carrito-linea">
                      <span>
                        Figura como llavero · herraje {producto.herrajeFigura.toLowerCase()} ·{' '}
                        {producto.formaFigura.toLowerCase()}
                        {producto.cantidad > 1 ? ` × ${producto.cantidad}` : ''}
                      </span>
                      <span>Incluido</span>
                    </div>
                  )}

                  {producto.llaveros.map((llavero, i) => (
                    <div className="carrito-linea" key={llavero.id}>
                      <span>
                        Llavero {i + 1}: “{llavero.nombre}” ·{' '}
                        cordón {llavero.cordon} · cinta {llavero.cinta} · letras {llavero.letras.toLowerCase()} · {llavero.herraje.toLowerCase()}
                        {llavero.forma ? ` · ${llavero.forma.toLowerCase()}` : ''}
                      </span>
                      <span>{dinero(PRECIO_LLAVERO_ACCESORIO)}</span>
                    </div>
                  ))}

                  <div className="carrito-linea">
                    <span>
                      {producto.base ? 'Con base circular negra' : 'Sin base'}
                    </span>
                    <span>$ 0</span>
                  </div>

                  <div className="carrito-linea">
                    <span>Sellado: {producto.sellado}</span>
                    <span>$ 0</span>
                  </div>

                  {producto.base && producto.llaveros.length > 0 && (
                    <p className="advertencia-llavero">
                      ⚠ El llavero será un accesorio adicional y no hará parte de la figurita.
                    </p>
                  )}

                  {producto.fotos.length > 0 && (
                    <p>
                      {producto.fotos.length} fotografía(s) seleccionada(s)
                    </p>
                  )}

                  {producto.descripcion && (
                    <p>Detalles: {producto.descripcion}</p>
                  )}

                  {producto.esRegalo && (
                    <p>🎁 Regalo para {producto.regaloPara}: “{producto.regaloMensaje}”</p>
                  )}
                  </details>
                </article>
              ))}
            </div>
          )}

          {/* CALENDARIO: ¿PARA CUÁNDO LO NECESITAS? */}
          {carrito.length > 0 && paso === 'carrito' && primeraFecha && (
            <>
              <details className="carrito-plegable carrito-fecha">
                <summary><span>Fecha deseada <small>{fechaEntrega?textoFecha(deClave(fechaEntrega)):'Opcional · elegir fecha'}</small></span></summary>
              <CalendarioEntrega minima={primeraFecha}
                dias={diasPedido}
                bloqueados={bloqueados}
                elegida={fechaEntrega}
                onElegir={setFechaEntrega}
              />
              </details>
              <AvisoFecha plan={agenda} deseada={fechaFinal}/>

              {MODO_PRIVADO&&<p className="flujo-nota">Confirma tu pago a tiempo para mantener la fecha estimada.</p>}
              {/* CASILLA OBLIGATORIA: conciencia de la fecha de entrega */}
              <label className="incluye-base" id="fecha-confirmar">
                <input
                  type="checkbox"
                  checked={aceptaFecha}
                  onChange={(e) => {
                    setAceptaFecha(e.target.checked);
                    if (e.target.checked) setErrorFecha('');
                  }}
                />

                <div>
                  <strong>Acepto el plazo estimado de preparación *</strong>
                  <p>
                    {!MODO_DEMO&&!CHECKOUT_PRUEBA ? (esTentativa && fechaSegura ? `Intentaremos llegar a la fecha que pediste. Si no es posible, se mantiene la preparación estimada para el ${textoFecha(fechaSegura)}. El transporte toma tiempo adicional.` : 'El plazo se calcula desde el inicio previsto en el taller y depende de que confirmes el pago a tiempo.') : esTentativa && fechaSegura
                      ? `Entiendo que mi fecha es tentativa y que la fecha segura de entrega es el ${textoFecha(fechaSegura)}.`
                      : fechaFinal
                        ? `Entiendo que mi pedido estará listo para el ${textoFecha(deClave(fechaFinal))}.`
                        : `Entiendo que mi pedido se entrega a más tardar el ${textoFecha(primeraFecha)}.`}
                  </p>
                </div>
              </label>

              {errorFecha && (
                <p className="advertencia-llavero" role="alert">
                  ⚠ {errorFecha}
                </p>
              )}
            </>
          )}

          {/* CÓDIGO DE DESCUENTO */}
          {carrito.length > 0 && paso === 'carrito' && (
            <div className="descuento-caja">
              {descuentoActivo ? (
                <div className="descuento-aplicado">
                  <span>
                    {vol.usa?"Tu descuento por cantidad es mayor. Conservamos ese beneficio.":"Código aplicado · "+PORCENTAJE_DESCUENTO+" %"}
                  </span>
                  <button type="button" onClick={quitarCodigo}>
                    Quitar
                  </button>
                </div>
              ) : (
                <details className="carrito-plegable">
                  <summary>¿Tienes un código de descuento?</summary>

                  <div className="descuento-fila">
                    <input
                      type="text"
                      value={codigoEscrito}
                      onChange={(e) => setCodigoEscrito(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          aplicarCodigo();
                        }
                      }}
                      placeholder="Escribe tu código"
                      autoCapitalize="characters"
                      autoComplete="off"
                    />

                    <button type="button" onClick={aplicarCodigo}>
                      Aplicar
                    </button>
                  </div>

                  {mensajeCodigo && (
                    <p className="descuento-mensaje error" role="status">
                      {mensajeCodigo}
                    </p>
                  )}
                </details>
              )}

              {descuentoActivo && !vol.usa && mensajeCodigo && (
                <p className="descuento-mensaje ok" role="status">
                  {mensajeCodigo}
                </p>
              )}
            </div>
          )}

          {/* DESTINO: se elige antes de calcular el anticipo */}
          {carrito.length > 0 && paso === 'carrito' && (
            <div className="destino-envio" id="destino-envio">
              <h4>¿A dónde enviamos tu pedido?</h4>
              <p>Elige tu destino para calcular el envío.</p>
              <div className="envio-form">
                <label>
                  <span>Departamento *</span>
                  <select
                    value={envio.departamento}
                    onChange={(e) => cambiarDestino('departamento', e.target.value)}
                    autoComplete="address-level1"
                    required
                  >
                    <option value="">Selecciona un departamento</option>
                    {DEPARTAMENTOS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>
                <label>
                  <span>Ciudad o municipio *</span>
                  <select
                    value={envio.codigoMunicipio}
                    onChange={(e) => cambiarDestino('codigoMunicipio', e.target.value)}
                    disabled={!envio.departamento}
                    required
                  >
                    <option value="">Selecciona tu municipio</option>
                    {(MUNICIPIOS[envio.departamento] || []).map((m) => (
                      <option key={m.codigo} value={m.codigo}>
                        {m.nombre}{m.areaNoMunicipalizada ? ' (área no municipalizada)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Tipo de entrega *</span>
                  <select
                    value={envio.areaEntrega}
                    onChange={(e) => cambiarDestino('areaEntrega', e.target.value)}
                    disabled={!municipioSeleccionado || municipioSeleccionado.areaNoMunicipalizada}
                    required
                  >
                    <option value="">Selecciona el tipo de entrega</option>
                    <option value="urbana">Casco urbano</option>
                    <option value="rural">Vereda, finca o zona rural especial</option>
                  </select>
                </label>
              </div>
              {resultadoEnvio && (
                <div className={`envio-resultado ${costoEnvio === 0 ? 'envio-gratis' : ''}`} role="status" aria-live="polite">
                  <div className="envio-resultado-linea">
                    <span>Zona {resultadoEnvio.zona} · {resultadoEnvio.nombre}</span>
                    <strong>{costoEnvio === 0 ? 'Gratis' : dinero(costoEnvio)}</strong>
                  </div>
                  {resultadoEnvio.zona === 1 && <p>Envío gratuito sin compra mínima.</p>}
                  {resultadoEnvio.zona === 4 && <p>Tarifa rural fija, sin envío gratis.</p>}
                  {(resultadoEnvio.zona === 2 || resultadoEnvio.zona === 3) && (
                    costoEnvio === 0
                      ? <p>¡Tu pedido tiene envío gratis!</p>
                      : <p>Te faltan {dinero(resultadoEnvio.faltante)} en productos para el envío gratis.</p>
                  )}
                  {(resultadoEnvio.zona===2 || resultadoEnvio.zona===3) && <div className="aj-envio-progress" role="progressbar" aria-label="Progreso para envío gratis" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.round(100*baseEnvio/resultadoEnvio.minimoGratis))}><span style={{width:`${Math.min(100,100*baseEnvio/resultadoEnvio.minimoGratis)}%`}}/></div>}
                  {carritoTieneCotizacion && <p>Valor provisional hasta confirmar el precio de todas las figuras.</p>}
                </div>
              )}
              <details className="envio-politica">
                <summary>Ver tarifas de envío</summary>
                <ul>
                  <li>Bogotá, Soacha, Chía, Cota, Funza, Madrid y Mosquera: gratis en casco urbano.</li>
                  <li>Nacional: {dinero(TARIFAS[2].tarifa)}; gratis desde {dinero(TARIFAS[2].minimoGratis)}.</li>
                  <li>Difícil acceso: {dinero(TARIFAS[3].tarifa)}; gratis en compras superiores a {dinero(TARIFAS[3].minimoGratis - 1)}.</li>
                  <li>Veredas y zonas rurales especiales: {dinero(TARIFAS[4].tarifa)}, sin envío gratis.</li>
                </ul>
                <p>El descuento por cantidad conserva el envío gratis. Si se aplica un cupón, el mínimo se calcula después del cupón.</p>
              </details>
              <p className="envio-cobertura">Despachamos desde Bogotá. Envíos sujetos a cobertura de la transportadora; destinos especiales se confirman por WhatsApp.</p>
            </div>
          )}

          {carrito.length > 0 && paso !== 'carrito' && resultadoEnvio && (
            <div className="envio-destino-confirmado">
              <strong>{envio.ciudad}, {envio.departamento}</strong>
              <small>{envio.areaEntrega === 'rural' ? 'Vereda / zona rural' : 'Casco urbano'} · Zona {resultadoEnvio.zona}</small>
            </div>
          )}

          {/* TOTAL */}
          {carrito.length > 0 && !['solicitud_publica','solicitud_web'].includes(paso) && (
            <div className="carrito-total">
              <div className="carrito-subtotal">
                <span>Subtotal de productos</span>
                <strong>{dinero(totalConocido)}</strong>
              </div>
              {valorDescuento>0 && (
                <div className="carrito-descuento">
                  <span>{vol.usa?`Por cantidad (${vol.porcentaje} %)`:`Por código (${PORCENTAJE_DESCUENTO} %)`}</span>
                  <strong>-{dinero(valorDescuento)}</strong>
                </div>
              )}
              <div className="carrito-envio-linea">
                <span>Envío{carritoTieneCotizacion && resultadoEnvio ? ' (provisional)' : ''}</span>
                <strong>{costoEnvio === null ? 'Por calcular' : costoEnvio === 0 ? 'Gratis' : dinero(costoEnvio)}</strong>
              </div>

              <div className="carrito-total-final">
                <span>{carritoTieneCotizacion ? 'Valores conocidos' : totalFinal === null ? 'Total de productos' : 'Total con envío'}</span>
                <strong>{dinero(totalFinal ?? subtotalNeto)}</strong>
              </div>

              {totalFinal === null ? (
                <p>Selecciona el destino para conocer el total y el anticipo.</p>
              ) : carritoTieneCotizacion ? (
                <p>
                  Algunas figuras requieren cotización. El total definitivo
                  y el anticipo del 50 % se calcularán cuando confirmemos
                  esos valores.
                </p>
              ) : (
                <>
                  <div className="carrito-anticipo">
                    <span>Anticipo para empezar (50 %)</span>
                    <strong>{dinero(anticipo)}</strong>
                  </div>

                  <p>
                    El saldo se paga cuando tu pedido esté listo. El total incluye el envío.
                  </p>
                </>
              )}
            </div>
          )}

          {/* PASOS DEL PEDIDO */}
          {carrito.length > 0 && (
            <div className="flujo-pedido">

              {paso !== 'carrito' && MODO_DEMO && !MODO_PRIVADO && (
                <ol className="flujo-pasos">
                  {['Pago', 'Envío', 'WhatsApp'].map((nombre, i) => (
                    <li
                      key={nombre}
                      className={
                        i === indicePaso ? 'activo' : i < indicePaso ? 'hecho' : ''
                      }
                    >
                      {i + 1} · {nombre}
                    </li>
                  ))}
                </ol>
              )}

              {/* INICIO */}
              {paso === 'carrito' && (
                <>
                  {estadoEnvio && <p className="pedido-estado" role="alert">{estadoEnvio}</p>}
                  <button
                    type="button"
                    className="cotizador-agregar"
                    onClick={irAPago}
                  >
                    Continuar con mi pedido →
                  </button>

                  <p className="flujo-nota">
                    {SOLICITUD_WEB?'Confirma tu destino y continúa al pago. Los encargos especiales se revisan antes de cobrar.':CHECKOUT_PRUEBA?'Confirma el destino y verifica el precio antes de simular un pago.':'Confirma el destino y continúa al pago con tarjeta o Bre-B. No se te cobrará hasta que confirmes el importe.'}
                  </p>
                </>
              )}

              {['solicitud_publica','solicitud_web'].includes(paso)&&<AvisoFecha plan={agenda} deseada={fechaFinal}/>}
              {paso==='solicitud_publica' && <SolicitudPublica carrito={carrito} envio={envio} descuento={descuentoActivo?CODIGO_DESCUENTO:''} fecha={fechaFinal||claveSegura} porCotizar={carritoTieneCotizacion} fechaTentativa={esTentativa} resumenWhatsApp={['¡Hola, Ajá Studio! Quiero confirmar este pedido y recibir mi enlace de pago.', construirDetalle(), `Destino: ${envio.ciudad}, ${envio.departamento} · ${envio.areaEntrega==='rural'?'Vereda / rural':'Casco urbano'}`, `Fecha deseada: ${fechaFinal||'Por confirmar'}`, `Total estimado: ${totalFinal==null?'Por confirmar':dinero(totalFinal)}${carritoTieneCotizacion?' (figuras pendientes de cotizar)':''}`, '¿Me pueden confirmar los detalles y enviar el enlace para pagar mi anticipo o el total?'].join('\n\n')} onBack={()=>setPaso('carrito')} onCompleted={()=>{setGuardarLocal(false);borrarCarrito().catch(()=>{})}}/>}
              {SOLICITUD_WEB && paso==='solicitud_web' && <SolicitudWebCheckout carrito={carrito} envio={envio} descuento={descuentoActivo?CODIGO_DESCUENTO:''} fecha={fechaFinal||claveSegura} porCotizar={carritoTieneCotizacion} fechaTentativa={esTentativa} onBack={()=>setPaso('carrito')}/>}
              {CHECKOUT_PRUEBA && paso==='checkout_prueba' && <CheckoutPrueba carrito={carrito} envio={envio} descuento={descuentoActivo?CODIGO_DESCUENTO:''} onBack={()=>setPaso('carrito')}/>}

              {/* PASO 1: PAGO */}
              {MODO_DEMO && !MODO_PRIVADO && paso === 'pago' && (
                <>
                  <h4>Paga tu anticipo</h4>

                  {MODO_DEMO ? <p className="pedido-estado">Modo de prueba. No realices un pago ni adjuntes datos reales.</p> : <>
                    <p className="flujo-texto">Recibimos pagos por medio de la llave Bre-B:</p>
                    <div className="llave-breb"><strong>{LLAVE_BREB}</strong><button type="button" onClick={copiarLlave}>{llaveCopiada?'¡Copiada!':'Copiar'}</button></div>
                  </>}

                  {carritoTieneCotizacion ? (
                    <p className="flujo-nota">
                      Algunas figuras requieren cotización, así que todavía no
                      hay un anticipo definitivo. Puedes continuar sin
                      comprobante: te confirmaremos el valor por WhatsApp.
                    </p>
                  ) : (
                    <div className="pago-monto">
                      <span>Anticipo a pagar (50 %)</span>
                      <strong>{dinero(anticipo)}</strong>
                    </div>
                  )}

                  {/* Fecha tentativa: sin garantía */}
                  {esTentativa && fechaSegura && (
                    <p className="nota-fecha-pago tentativa">
                      📅 Pediste tu figura para el{' '}
                      <strong>{textoFecha(deClave(fechaFinal))}</strong>. Es una
                      fecha tentativa: la tendremos en cuenta y haremos todo lo
                      posible por acercarnos, pero no podemos asegurarla. Lo que
                      sí te aseguramos es que la tendrás, a más tardar, el{' '}
                      <strong>{textoFecha(fechaSegura)}</strong>. Entre más
                      pronto pagues el anticipo, más opciones tenemos.
                    </p>
                  )}

                  {!MODO_DEMO && <label className="flujo-campo">
                    <span>
                      Comprobante de pago del anticipo
                      {!carritoTieneCotizacion && ' *'}
                    </span>

                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) =>
                        setComprobante(e.target.files?.[0] || null)
                      }
                    />
                  </label>}

                  {comprobante && (
                    <p className="flujo-nota">Adjuntaste: {comprobante.name}</p>
                  )}

                  {estadoEnvio && (
                    <p className="pedido-estado" role="status">{estadoEnvio}</p>
                  )}

                  <div className="flujo-botones">
                    <button
                      type="button"
                      className="flujo-volver"
                      onClick={() => {
                        setEstadoEnvio('');
                        setPaso('carrito');
                      }}
                    >
                      ← Volver
                    </button>

                    <button
                      type="button"
                      className="cotizador-agregar"
                      onClick={irAEnvio}
                    >
                      Continuar →
                    </button>
                  </div>
                </>
              )}

              {/* PASO 2: DATOS DE ENVÍO */}
              {MODO_DEMO && !MODO_PRIVADO && paso === 'envio' && (
                <>
                  <h4>Datos de envío</h4>

                  <p className="flujo-texto">
                    Escríbelos tal como los necesita la transportadora.
                  </p>

                  <div className="envio-form">
                    <label>
                      <span>Nombres y apellidos</span>
                      <input
                        type="text"
                        autoComplete="name"
                        value={envio.nombre}
                        onChange={(e) => cambiarEnvio('nombre', e.target.value)}
                      />
                    </label>

                    <div className="fila-doble">
                      <label>
                        <span>Tipo de documento</span>
                        <select
                          value={envio.tipoDocumento}
                          onChange={(e) =>
                            cambiarEnvio('tipoDocumento', e.target.value)
                          }
                        >
                          <option value="CC">CC</option>
                          <option value="CE">CE</option>
                          <option value="NIT">NIT</option>
                          <option value="Pasaporte">Pasaporte</option>
                        </select>
                      </label>

                      <label>
                        <span>Número de documento</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={envio.documento}
                          onChange={(e) =>
                            cambiarEnvio('documento', e.target.value)
                          }
                        />
                      </label>
                    </div>

                    <label>
                      <span>Número de celular</span>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={envio.celular}
                        onChange={(e) => cambiarEnvio('celular', e.target.value)}
                      />
                    </label>

                    <label>
                      <span>Correo electrónico</span>
                      <input
                        type="email"
                        autoComplete="email"
                        value={envio.correo}
                        onChange={(e) => cambiarEnvio('correo', e.target.value)}
                      />
                    </label>

                    <label>
                      <span>Tipo de dirección</span>
                      <select
                        value={envio.tipoDireccion}
                        onChange={(e) =>
                          cambiarEnvio('tipoDireccion', e.target.value)
                        }
                      >
                        <option value="Casa">Casa</option>
                        <option value="Apartamento">Apartamento</option>
                        <option value="Oficina">Oficina</option>
                        {envio.areaEntrega === 'rural' && <option value="Finca / vereda">Finca / vereda</option>}
                        <option value="Otro">Otro</option>
                      </select>
                    </label>

                    <label>
                      <span>{envio.areaEntrega === 'rural' ? 'Dirección y referencias para llegar' : 'Dirección (número y nomenclatura)'}</span>
                      <input
                        type="text"
                        placeholder={envio.areaEntrega === 'rural' ? 'Ej. finca, km, vía o referencia' : 'Ej. Cra 7 #6B-30'}
                        value={envio.direccion}
                        onChange={(e) => cambiarEnvio('direccion', e.target.value)}
                      />
                    </label>

                    <label>
                      <span>Complemento (si aplica)</span>
                      <input
                        type="text"
                        placeholder="Torre, apartamento, interior…"
                        value={envio.complemento}
                        onChange={(e) =>
                          cambiarEnvio('complemento', e.target.value)
                        }
                      />
                    </label>

                    <label>
                      <span>{envio.areaEntrega === 'rural' ? 'Vereda, finca o sector' : 'Barrio'}</span>
                      <input
                        type="text"
                        value={envio.barrio}
                        onChange={(e) => cambiarEnvio('barrio', e.target.value)}
                      />
                    </label>
                  </div>

                  {estadoEnvio && (
                    <p className="pedido-estado" role="status">{estadoEnvio}</p>
                  )}

                  <div className="flujo-botones">
                    <button
                      type="button"
                      className="flujo-volver"
                      onClick={() => {
                        setEstadoEnvio('');
                        setPaso('pago');
                      }}
                      disabled={enviando}
                    >
                      ← Volver
                    </button>

                    <button
                      type="button"
                      className="cotizador-agregar"
                      onClick={enviarPedido}
                      disabled={enviando}
                    >
                      {enviando ? 'Enviando…' : 'Enviar pedido →'}
                    </button>
                  </div>
                </>
              )}

              {/* PASO 3: COMPLETAR EN WHATSAPP */}
              {MODO_DEMO && !MODO_PRIVADO && paso === 'listo' && (
                <div className="flujo-listo">
                  <span className="flujo-check">✓</span>

                  <h4>{MODO_DEMO?'¡Pedido de prueba listo!':'¡Recibimos tu pedido!'}</h4>

                  {numeroPedido && (
                    <p className="flujo-nota">
                      Número de pedido: <strong>{numeroPedido}</strong>
                    </p>
                  )}

                  <p className="flujo-texto">
                    {MODO_DEMO?'Esta vista no envió datos. En la tienda real, el siguiente paso te lleva a WhatsApp.':'Completa tu pedido por WhatsApp para confirmarlo con nosotros.'}
                  </p>

                  {estadoEnvio && (
                    <p className="pedido-estado" role="status">{estadoEnvio}</p>
                  )}

                  <button
                    type="button"
                    className="cotizador-agregar"
                    onClick={abrirWhatsapp}
                  >
                    Completar tu pedido ↗
                  </button>

                  <button
                    type="button"
                    className="flujo-volver flujo-otro"
                    onClick={hacerOtroPedido}
                  >
                    Hacer otro pedido
                  </button>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

export default Cotizador;
