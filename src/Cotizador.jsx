import { useEffect, useState } from 'react';
import './Cotizador.css';
import './Pasos.css';
import './Mostrario.css';

const opcionesMascotas = [
  'Bonitos y Gorditos',
  'Realistas',
  'Cabezoncitos',
];

// ─────────────────────────────────────────────
// TABLA DE PRECIOS
// Cambia aquí los valores. Si un precio está en null,
// la página muestra "Por cotizar".
// ─────────────────────────────────────────────
const PRECIOS = {
  // Personalizados de 12 cm: precio por cantidad de figuras
  personalizada12: {
    1: 120000,
    2: 200000,
  },

  // Personas: precio de UNA figura por talla
  personas: {
    S: 75000,
    M: 83000,
  },

  // Mascotas: precio de UNA figura por estilo y talla
  // ("unica" = el estilo tiene una sola talla)
  mascotas: {
    'Bonitos y Gorditos': { unica: 55000 },
    Realistas: { S: 50000, M: 65000 },
    Cabezoncitos: { unica: 50000 },
  },

  // Cada llavero
  llavero: 7000,
};

// MEDIDAS DE CADA TALLA
const MEDIDAS = {
  personas: { S: '7.5 cm', M: '9 cm' },
  mascotas: {
    'Bonitos y Gorditos': { unica: '5.5 cm' },
    Realistas: { S: '5 cm', M: '6.5 cm' },
    Cabezoncitos: { unica: '5 cm' },
  },
};

// ─────────────────────────────────────────────
// MOSTRARIO DE LLAVEROS
// Cada color tiene: nombre, "fondo" (color de respaldo) y "foto"
// (nombre del archivo dentro de public/images/mostrario/).
// Si la foto existe, se muestra; si no, se ve el color de respaldo.
// ─────────────────────────────────────────────
const BASE = import.meta.env.BASE_URL;
const CARPETA_FOTOS = `${BASE}images/mostrario/`;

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
  { nombre: 'Rosado cuadros', fondo: cuadros('#f3b6c8'), foto: 'cinta-rosado-cuadros.webp' },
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
    nombre: 'Pasteles (colores sorpresa)',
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
                src={`${CARPETA_FOTOS}${op.foto}`}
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
  if (tipo === 'personalizada') return '8 a 10 días hábiles';
  if (tipo === 'mascotas' && subcategoria !== 'Realistas') return '4 días hábiles';
  return '6 días hábiles';
}

// ¿El estilo de mascota tiene talla única?
const esTallaUnica = (tipo, subcategoria) =>
  tipo === 'mascotas' && PRECIOS.mascotas[subcategoria]?.unica != null;

// ─────────────────────────────────────────────
// ENVÍO DEL PEDIDO
// WHATSAPP: número con indicativo de país, sin + ni espacios.
// CLOUDINARY: donde se guardan las fotos y comprobantes.
// SHEETS_URL: dirección de tu Google Apps Script (termina en /exec).
//   Ahí se guarda cada pedido en tu hoja de cálculo.
// LLAVE_BREB: llave donde reciben los pagos.
// ─────────────────────────────────────────────
const WHATSAPP = '573202651103';
const CLOUDINARY_CLOUD = 'h1zf8njp';
const CLOUDINARY_PRESET = 'wfapi1pq';
const SHEETS_URL =
  'https://script.google.com/macros/s/AKfycbyUgCgpTFQCg6hOeSTioFLHsIbyYtfKmt6zcz5-IUoGQtp03_aHv-gs3z0rePdkuBnUdA/exec';
const LLAVE_BREB = '@ajastudio';

// Sube un archivo (foto o comprobante) a Cloudinary y devuelve el enlace
async function subirFoto(archivo, carpeta = 'aja-pedidos') {
  const form = new FormData();
  form.append('file', archivo);
  form.append('upload_preset', CLOUDINARY_PRESET);
  form.append('folder', carpeta);

  const respuesta = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`,
    { method: 'POST', body: form }
  );

  if (!respuesta.ok) throw new Error('No se pudo subir el archivo');

  const datos = await respuesta.json();
  return datos.secure_url;
}

// Guarda el pedido en Google Sheets (si falla, WhatsApp igual funciona)
async function guardarPedido(datos) {
  if (!SHEETS_URL.startsWith('https://')) return;

  try {
    await fetch(SHEETS_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(datos),
    });
  } catch {
    // No bloqueamos el pedido por WhatsApp
  }
}

const dinero = (valor) =>
  valor.toLocaleString('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  });

// Devuelve el precio total de las figuras, o null si falta cotizar
function calcularPrecioFigura({ tipo, medida, cantidad, talla, subcategoria }) {
  if (tipo === 'personalizada') {
    if (medida !== '12') return null;
    return PRECIOS.personalizada12[cantidad] ?? null;
  }

  if (tipo === 'personas') {
    const unidad = PRECIOS.personas[talla];
    return unidad == null ? null : unidad * cantidad;
  }

  if (tipo === 'mascotas') {
    const estilo = PRECIOS.mascotas[subcategoria] || {};
    const unidad = estilo.unica ?? estilo[talla];
    return unidad == null ? null : unidad * cantidad;
  }

  return null;
}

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

// Datos de envío vacíos
const ENVIO_VACIO = {
  nombre: '',
  tipoDocumento: 'CC',
  documento: '',
  celular: '',
  correo: '',
  ciudad: '',
  tipoDireccion: 'Casa',
  direccion: '',
  complemento: '',
  barrio: '',
};

// Número único de pedido (se usa en Google Sheets y en WhatsApp)
const crearIdPedido = () => 'AJA-' + Date.now().toString(36).toUpperCase();

function Cotizador({
  tipoInicial = 'personalizada',
  subcategoriaInicial = 'Bonitos y Gorditos',
  seleccionId = 0,
}) {
  // TIPO DE FIGURA
  const [tipo, setTipo] = useState(tipoInicial);
  const [subcategoria, setSubcategoria] = useState(subcategoriaInicial);

  // CARACTERÍSTICAS DE LA FIGURA
  const [talla, setTalla] = useState('M');
  const [medida, setMedida] = useState('12');
  const [otraMedida, setOtraMedida] = useState('');
  const [cantidad, setCantidad] = useState(1);

  // LLAVEROS (puede haber varios, cada uno con su nombre)
  const [conLlavero, setConLlavero] = useState(false);
  const [llaveros, setLlaveros] = useState([]);

  // BASE (opcional, sin costo)
  const [conBase, setConBase] = useState(false);

  // DESCRIPCIÓN Y FOTOGRAFÍAS
  const [descripcion, setDescripcion] = useState('');
  const [fotos, setFotos] = useState([]);

  // CARRITO Y MENSAJES
  const [carrito, setCarrito] = useState([]);
  const [mensaje, setMensaje] = useState('');

  // PASOS DEL PEDIDO: carrito → pago → envio → listo
  const [paso, setPaso] = useState('carrito');
  const [comprobante, setComprobante] = useState(null);
  const [llaveCopiada, setLlaveCopiada] = useState(false);
  const [envio, setEnvio] = useState(ENVIO_VACIO);
  const [urlWhatsapp, setUrlWhatsapp] = useState('');
  const [numeroPedido, setNumeroPedido] = useState('');
  const [estadoEnvio, setEstadoEnvio] = useState('');
  const [enviando, setEnviando] = useState(false);

  const nombreTipo = {
    personalizada: 'Personalizados',
    personas: 'Igual, pero mini',
    mascotas: 'Ellos, pero mini',
  };

  function limpiarFormulario() {
    setTalla('M');
    setMedida('12');
    setOtraMedida('');
    setCantidad(1);
    setConLlavero(false);
    setLlaveros([]);
    setConBase(false);
    setDescripcion('');
    setFotos([]);
  }

  // CUANDO ELIGEN "COTIZAR" EN UNA LÍNEA:
  // ACTUALIZAR EL FORMULARIO SIN BORRAR EL CARRITO.
  useEffect(() => {
    setTipo(tipoInicial);
    setSubcategoria(subcategoriaInicial);
    limpiarFormulario();
    setMensaje('');
  }, [tipoInicial, subcategoriaInicial, seleccionId]);

  // Si el carrito queda vacío, volver al primer paso
  useEffect(() => {
    if (carrito.length === 0 && paso !== 'listo') setPaso('carrito');
  }, [carrito.length, paso]);

  // PRECIOS EN VIVO
  const precioFigura = calcularPrecioFigura({
    tipo,
    medida,
    cantidad,
    talla,
    subcategoria,
  });

  const precioLlaveros = conLlavero ? llaveros.length * PRECIOS.llavero : 0;

  const totalProducto =
    precioFigura === null ? null : precioFigura + precioLlaveros;

  // LLAVEROS
  function activarLlavero(activo) {
    if (activo && conBase) return; // base y llavero no se combinan
    setConLlavero(activo);
    if (activo && llaveros.length === 0) setLlaveros([crearLlavero()]);
  }

  function agregarLlavero() {
    setLlaveros((actual) => [...actual, crearLlavero()]);
  }

  function quitarLlavero(id) {
    setLlaveros((actual) => {
      const resto = actual.filter((llavero) => llavero.id !== id);
      if (resto.length === 0) setConLlavero(false);
      return resto;
    });
  }

  function cambiarLlavero(id, campo, valor) {
    setLlaveros((actual) =>
      actual.map((llavero) => {
        if (llavero.id !== id) return llavero;
        return { ...llavero, [campo]: valor };
      })
    );
  }

  // AGREGAR PRODUCTO
  function agregarAlCarrito() {
    setMensaje('');

    if (paso === 'listo') {
      setMensaje('Tu pedido ya fue enviado. Pulsa "Hacer otro pedido" para empezar uno nuevo.');
      return;
    }

    if (tipo === 'personalizada' && medida === 'otra') {
      const medidaNumerica = Number(otraMedida);

      if (!Number.isFinite(medidaNumerica) || medidaNumerica <= 0) {
        setMensaje('Indica una medida válida para tu figura.');
        return;
      }
    }

    if (conLlavero) {
      const sinNombre = llaveros.findIndex((l) => !l.nombre.trim());
      if (sinNombre !== -1) {
        setMensaje(`Escribe el nombre del llavero ${sinNombre + 1}.`);
        return;
      }

      const sinCordon = llaveros.findIndex((l) => !l.cordon);
      if (sinCordon !== -1) {
        setMensaje(`Elige el color del cordón del llavero ${sinCordon + 1}.`);
        return;
      }

      const sinCinta = llaveros.findIndex((l) => !l.cinta);
      if (sinCinta !== -1) {
        setMensaje(`Elige el color de la cinta del llavero ${sinCinta + 1}.`);
        return;
      }
    }

    const nuevoProducto = {
      id: `${Date.now()}-${Math.random()}`,

      tipo,
      nombreTipo: nombreTipo[tipo],
      subcategoria: tipo === 'mascotas' ? subcategoria : null,

      talla:
        tipo === 'personalizada'
          ? null
          : esTallaUnica(tipo, subcategoria)
            ? 'única'
            : talla,

      medida:
        tipo === 'personalizada'
          ? medida === '12'
            ? '12 cm'
            : `${Number(otraMedida)} cm`
          : null,

      cantidad,
      precioFigura,

      llaveros: conLlavero
        ? llaveros.map((l) => ({
            ...l,
            nombre: l.nombre.trim(),
            forma: tipo === 'mascotas' ? l.forma : '',
          }))
        : [],

      precioLlaveros,

      base: conBase,

      descripcion,
      fotos: [...fotos],
    };

    // Agregar sin eliminar los productos anteriores.
    setCarrito((actual) => [...actual, nuevoProducto]);

    // Si había avanzado de paso, vuelve al inicio para revisar el nuevo total
    setPaso('carrito');
    setEstadoEnvio('');

    setMensaje('¡Tu figura se agregó al carrito!');
    limpiarFormulario();
  }

  // ELIMINAR PRODUCTO
  function eliminarDelCarrito(id) {
    setCarrito((actual) =>
      actual.filter((producto) => producto.id !== id)
    );
  }

  // RESUMEN DEL CARRITO
  const carritoTieneCotizacion = carrito.some(
    (producto) => producto.precioFigura === null
  );

  const totalConocido = carrito.reduce(
    (total, producto) =>
      total +
      (producto.precioFigura ?? 0) +
      producto.precioLlaveros,
    0
  );

  // ─────────────────────────────────────────
  // PASOS: PAGO → ENVÍO → WHATSAPP
  // ─────────────────────────────────────────
  function irAPago() {
    setEstadoEnvio('');
    setPaso('pago');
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
    if (!carritoTieneCotizacion && !comprobante) {
      setEstadoEnvio('Adjunta el comprobante de pago del anticipo para continuar.');
      return;
    }
    setEstadoEnvio('');
    setPaso('envio');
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
    if (!envio.ciudad.trim()) return 'Escribe tu ciudad.';
    if (!envio.direccion.trim()) return 'Escribe tu dirección.';
    if (!envio.barrio.trim()) return 'Escribe tu barrio.';
    return '';
  }

  // TEXTO DEL PEDIDO (se usa para WhatsApp)
  // fotosPorProducto: enlaces de las fotos ya subidas, por producto
  function construirDetalle(fotosPorProducto = {}) {
    return carrito
      .map((p, i) => {
        const lineas = [
          `${i + 1}. *${p.nombreTipo}*${p.subcategoria ? ` · ${p.subcategoria}` : ''}`,
          `   • ${p.medida || `Talla ${p.talla}`} · ${p.cantidad} figura(s): ${
            p.precioFigura === null ? 'por cotizar' : dinero(p.precioFigura)
          }`,
          `   • ${p.base ? 'Con base circular negra' : 'Sin base'}`,
        ];

        p.llaveros.forEach((l, n) => {
          lineas.push(
            `   • Llavero ${n + 1} "${l.nombre}" (cordón ${l.cordon}, cinta ${l.cinta}, letras ${l.letras.toLowerCase()}, herraje ${l.herraje.toLowerCase()}${
              l.forma ? `, ${l.forma.toLowerCase()}` : ''
            }): ${dinero(PRECIOS.llavero)}`
          );
        });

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
    const bloqueTotal = carritoTieneCotizacion
      ? `💰 *Valores conocidos:* ${dinero(totalConocido)}\n   _(hay figuras por cotizar: me confirman el valor)_`
      : `💰 *Total:* ${dinero(totalConocido)}\n💳 *Anticipo (50 %):* ${dinero(
          Math.ceil(totalConocido / 2)
        )}`;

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
      bloqueTotal,
      comprobanteUrl
        ? `🧾 *Comprobante:* ${comprobanteUrl}`
        : '🧾 *Comprobante:* lo envío por aquí',
      '',
      '📦 *DATOS DE ENVÍO*',
      `👤 ${envio.nombre}`,
      `📱 ${envio.celular}`,
      `📍 ${envio.ciudad} · ${envio.barrio}`,
      '',
      '¡Gracias! Quedo pendiente 💛',
    ].join('\n');
  }

  // ENVIAR PEDIDO: sube comprobante y fotos, guarda todo en
  // Google Sheets y deja listo el botón para completar en WhatsApp
  async function enviarPedido() {
    if (enviando) return;
    setEstadoEnvio('');

    const error = validarEnvio();
    if (error) {
      setEstadoEnvio(error);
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
      total: totalConocido,
      porCotizar: carritoTieneCotizacion,
      comprobante: comprobanteUrl,
      envio: {
        nombre: envio.nombre.trim(),
        tipoDocumento: envio.tipoDocumento,
        documento: envio.documento.trim(),
        celular: envio.celular.trim(),
        correo: envio.correo.trim(),
        ciudad: envio.ciudad.trim(),
        tipoDireccion: envio.tipoDireccion,
        direccion: envio.direccion.trim(),
        complemento: envio.complemento.trim(),
        barrio: envio.barrio.trim(),
      },
      productos: carrito.map((p) => ({
        linea: p.nombreTipo,
        estilo: p.subcategoria,
        medida: p.medida || (p.talla ? `Talla ${p.talla}` : ''),
        cantidad: p.cantidad,
        precioFigura: p.precioFigura,
        base: p.base,
        descripcion: p.descripcion,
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
    const ventana = window.open(urlWhatsapp, '_blank');
    if (!ventana) window.location.href = urlWhatsapp;
  }

  function hacerOtroPedido() {
    setCarrito([]);
    setComprobante(null);
    setEnvio(ENVIO_VACIO);
    setUrlWhatsapp('');
    setNumeroPedido('');
    setEstadoEnvio('');
    setMensaje('');
    setPaso('carrito');
  }

  const indicePaso = { pago: 0, envio: 1, listo: 2 }[paso];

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

      <div className="cotizador-layout">

        {/* FORMULARIO */}
        <div className="cotizador-form">

          {/* PASO 1 */}
          <div className="cotizador-paso">
            <span className="cotizador-numero">01</span>

            <div>
              <h3>¿Qué figura quieres?</h3>
              <p>Selecciona el tipo de figura que quieres pedir.</p>
            </div>
          </div>

          <div className="cotizador-campos">

            <label className="campo-completo">
              Tipo de figura

              <select
                value={tipo}
                onChange={(e) => {
                  setTipo(e.target.value);
                  setMensaje('');
                }}
              >
                <option value="personalizada">
                  Personalizados · Otras figuras
                </option>

                <option value="personas">
                  Igual, pero mini · Personas
                </option>

                <option value="mascotas">
                  Ellos, pero mini · Mascotas
                </option>
              </select>
            </label>

            {/* SUBCATEGORÍAS DE MASCOTAS */}
            {tipo === 'mascotas' && (
              <div className="campo-completo">
                Estilo de tu mascota

                <div className="estilo-opciones" role="radiogroup">
                  {opcionesMascotas.map((opcion) => (
                    <button
                      type="button"
                      key={opcion}
                      role="radio"
                      aria-checked={subcategoria === opcion}
                      className={`estilo-chip ${subcategoria === opcion ? 'activo' : ''}`}
                      onClick={() => setSubcategoria(opcion)}
                    >
                      {opcion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* MEDIDA DE FIGURAS PERSONALIZADAS */}
            {tipo === 'personalizada' ? (
              <>
                <label>
                  Tamaño de la figura

                  <select
                    value={medida}
                    onChange={(e) => setMedida(e.target.value)}
                  >
                    <option value="12">12 cm</option>
                    <option value="otra">Otro tamaño</option>
                  </select>
                </label>

                {medida === 'otra' && (
                  <label>
                    ¿Cuántos centímetros?

                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={otraMedida}
                      onChange={(e) => setOtraMedida(e.target.value)}
                      placeholder="Ej. 15"
                    />
                  </label>
                )}
              </>
            ) : esTallaUnica(tipo, subcategoria) ? (
              <label>
                Talla

                <div className="talla-unica">
                  Talla única · {MEDIDAS.mascotas[subcategoria].unica}
                </div>
              </label>
            ) : (
              <label>
                Talla

                <select
                  value={talla}
                  onChange={(e) => setTalla(e.target.value)}
                >
                  {['S', 'M'].map((t) => {
                    const medidas =
                      tipo === 'personas'
                        ? MEDIDAS.personas
                        : MEDIDAS.mascotas[subcategoria];
                    const precios =
                      tipo === 'personas'
                        ? PRECIOS.personas
                        : PRECIOS.mascotas[subcategoria];
                    return (
                      <option key={t} value={t}>
                        Talla {t} · {medidas[t]} · {dinero(precios[t])}
                      </option>
                    );
                  })}
                </select>
              </label>
            )}

            <label>
              Cantidad de figuras

              <select
                value={cantidad}
                onChange={(e) => setCantidad(Number(e.target.value))}
              >
                <option value={1}>1 figura</option>
                <option value={2}>2 figuras</option>
                <option value={3}>3 figuras</option>
                <option value={4}>4 figuras</option>
                <option value={5}>5 figuras</option>
              </select>
            </label>
          </div>

          {/* PRECIO DE LA FIGURA */}
          <div className="precio-figura">
            <span>Valor de {cantidad === 1 ? 'la figura' : 'las figuras'}</span>
            {precioFigura === null ? (
              <strong className="por-cotizar">Por cotizar</strong>
            ) : (
              <strong>{dinero(precioFigura)}</strong>
            )}
          </div>

          <p className="tabla-precios">
            {tipo === 'personalizada' && medida === '12' && (
              <>
                12 cm · 1 figura {dinero(PRECIOS.personalizada12[1])} ·
                2 figuras {dinero(PRECIOS.personalizada12[2])} ·{' '}
              </>
            )}
            {tipo === 'personas' &&
              '¿Otro tamaño? Cada cm adicional sobre la talla S suma aprox. 10 %. '}
            {tipo === 'mascotas' && subcategoria === 'Realistas' &&
              '¿Otro tamaño? Cada cm adicional sobre la talla S suma aprox. 6 %. '}
            Envío incluido · Entrega en {tiempoEntrega(tipo, subcategoria)}.
          </p>

          {/* BASE OPCIONAL */}
          <label className={`incluye-base ${conLlavero ? 'bloqueada' : ''}`}>
            <input
              type="checkbox"
              checked={conBase}
              disabled={conLlavero}
              onChange={(e) => setConBase(e.target.checked)}
            />

            <div>
              <strong>Quiero la base circular negra</strong>
              <p>
                {conLlavero
                  ? 'No se puede combinar con llaveros. Quita los llaveros para elegirla.'
                  : 'Es opcional, no tiene costo adicional y no se combina con llaveros.'}
              </p>
            </div>
          </label>

          <div className="cotizador-separador" />

          {/* PASO 2: LLAVEROS */}
          <div className="cotizador-paso">
            <span className="cotizador-numero">02</span>

            <div>
              <h3>Agrega llaveros</h3>
              <p>Puedes agregar varios, cada uno con su propio nombre.</p>
            </div>
          </div>

          {/* FOTO DE EJEMPLO DEL LLAVERO */}
          <figure className="llavero-ejemplo">
            <img
              src={`${BASE}images/llavero-ejemplo.webp`}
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

          <label className={`opcion-checkbox ${conBase ? 'bloqueada' : ''}`}>
            <input
              type="checkbox"
              checked={conLlavero}
              disabled={conBase}
              onChange={(e) => activarLlavero(e.target.checked)}
            />

            <span>
              <strong>Quiero agregar llaveros personalizados</strong>
              <small>
                {conBase
                  ? 'No se puede combinar con la base. Desmarca la base para elegirlos.'
                  : `${dinero(PRECIOS.llavero)} cada llavero · no se combina con la base`}
              </small>
            </span>
          </label>

          {conLlavero && (
            <div className="llaveros-lista">
              {llaveros.map((llavero, indice) => (
                <div className="llavero-item" key={llavero.id}>
                  <div className="llavero-cabecera">
                    <strong>Llavero {indice + 1}</strong>

                    <span>
                      {dinero(PRECIOS.llavero)}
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
                herraje (plateado o dorado). Los pasteles se envían en
                colores sorpresa.
              </p>
            </div>
          )}

          <div className="cotizador-separador" />

          {/* PASO 3: FOTOGRAFÍAS */}
          <div className="cotizador-paso">
            <span className="cotizador-numero">03</span>

            <div>
              <h3>Cuéntanos tu idea</h3>
              <p>Agrega fotografías y detalles para crear tu figura.</p>
            </div>
          </div>

          <label className="campo-completo">
            Fotografías de referencia

            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) =>
                setFotos(Array.from(e.target.files || []))
              }
            />

            <small className="ayuda-campo">
              Puedes seleccionar varias fotografías.
            </small>
          </label>

          {fotos.length > 0 && (
            <p className="archivos-seleccionados">
              {fotos.length} archivo(s):{' '}
              {fotos.map((foto) => foto.name).join(', ')}
            </p>
          )}

          <label className="campo-completo">
            Detalles o instrucciones especiales

            <textarea
              rows="4"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Cuéntanos cómo imaginas tu figura..."
            />
          </label>

          {/* RESUMEN DE ESTE PRODUCTO */}
          <div className="resumen-producto">
            <div>
              <span>
                {cantidad} {cantidad === 1 ? 'figura' : 'figuras'}
              </span>
              <span>
                {precioFigura === null ? 'Por cotizar' : dinero(precioFigura)}
              </span>
            </div>

            {conLlavero && llaveros.length > 0 && (
              <div>
                <span>
                  {llaveros.length} {llaveros.length === 1 ? 'llavero' : 'llaveros'} ×{' '}
                  {dinero(PRECIOS.llavero)}
                </span>
                <span>{dinero(precioLlaveros)}</span>
              </div>
            )}

            <div className="resumen-total">
              <span>Total de este producto</span>
              <strong>
                {totalProducto === null
                  ? precioLlaveros > 0
                    ? `${dinero(precioLlaveros)} + figura por cotizar`
                    : 'Por cotizar'
                  : dinero(totalProducto)}
              </strong>
            </div>
          </div>

          <button
            type="button"
            className="cotizador-agregar"
            onClick={agregarAlCarrito}
          >
            Agregar al carrito +
          </button>

          {mensaje && (
            <p className="cotizador-mensaje" role="status">
              {mensaje}
            </p>
          )}
        </div>

        {/* CARRITO */}
        <aside className="carrito-panel">

          <span className="eyebrow">TU PEDIDO</span>

          <h3>
            Mi carrito <span>({carrito.length})</span>
          </h3>

          {carrito.length === 0 ? (
            <p className="carrito-vacio">
              Todavía no has agregado figuras.
              Configura la primera y aparecerá aquí.
            </p>
          ) : (
            <div className="carrito-lista">

              {carrito.map((producto, indice) => (
                <article className="carrito-item" key={producto.id}>

                  <div className="carrito-item-cabecera">
                    <strong>
                      {indice + 1}. {producto.nombreTipo}
                    </strong>

                    {paso !== 'listo' && (
                      <button
                        type="button"
                        onClick={() => eliminarDelCarrito(producto.id)}
                        aria-label="Eliminar producto"
                      >
                        Quitar
                      </button>
                    )}
                  </div>

                  {producto.subcategoria && (
                    <p>Estilo: {producto.subcategoria}</p>
                  )}

                  <div className="carrito-linea">
                    <span>
                      {producto.medida || `Talla ${producto.talla}`} ·{' '}
                      {producto.cantidad} figura(s)
                    </span>
                    <span>
                      {producto.precioFigura === null
                        ? 'Por cotizar'
                        : dinero(producto.precioFigura)}
                    </span>
                  </div>

                  {producto.llaveros.map((llavero, i) => (
                    <div className="carrito-linea" key={llavero.id}>
                      <span>
                        Llavero {i + 1}: “{llavero.nombre}” ·{' '}
                        cordón {llavero.cordon} · cinta {llavero.cinta} · letras {llavero.letras.toLowerCase()} · {llavero.herraje.toLowerCase()}
                        {llavero.forma ? ` · ${llavero.forma.toLowerCase()}` : ''}
                      </span>
                      <span>{dinero(PRECIOS.llavero)}</span>
                    </div>
                  ))}

                  <div className="carrito-linea">
                    <span>
                      {producto.base ? 'Con base circular negra' : 'Sin base'}
                    </span>
                    <span>$ 0</span>
                  </div>

                  {producto.fotos.length > 0 && (
                    <p>
                      {producto.fotos.length} fotografía(s) seleccionada(s)
                    </p>
                  )}

                  {producto.descripcion && (
                    <p>Detalles: {producto.descripcion}</p>
                  )}
                </article>
              ))}
            </div>
          )}

          {/* TOTAL */}
          {carrito.length > 0 && (
            <div className="carrito-total">
              <div>
                <span>
                  {carritoTieneCotizacion ? 'Valores conocidos' : 'Total'}
                </span>
                <strong>{dinero(totalConocido)}</strong>
              </div>

              {carritoTieneCotizacion ? (
                <p>
                  Algunas figuras requieren cotización. El total definitivo
                  y el anticipo del 50 % se calcularán cuando confirmemos
                  esos valores.
                </p>
              ) : (
                <>
                  <div className="carrito-anticipo">
                    <span>Anticipo para empezar (50 %)</span>
                    <strong>{dinero(Math.ceil(totalConocido / 2))}</strong>
                  </div>

                  <p>
                    El anticipo no es reembolsable. El otro 50 % se paga
                    cuando tu pedido esté listo. Envío incluido.
                  </p>
                </>
              )}
            </div>
          )}

          {/* PASOS DEL PEDIDO */}
          {carrito.length > 0 && (
            <div className="flujo-pedido">

              {paso !== 'carrito' && (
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
                  <button
                    type="button"
                    className="cotizador-agregar"
                    onClick={irAPago}
                  >
                    Continuar con mi pedido →
                  </button>

                  <p className="flujo-nota">
                    Sigue el pago del anticipo y tus datos de envío.
                  </p>
                </>
              )}

              {/* PASO 1: PAGO */}
              {paso === 'pago' && (
                <>
                  <h4>Paga tu anticipo</h4>

                  <p className="flujo-texto">
                    Recibimos pagos por medio de la llave Bre-B:
                  </p>

                  <div className="llave-breb">
                    <strong>{LLAVE_BREB}</strong>
                    <button type="button" onClick={copiarLlave}>
                      {llaveCopiada ? '¡Copiada!' : 'Copiar'}
                    </button>
                  </div>

                  {carritoTieneCotizacion ? (
                    <p className="flujo-nota">
                      Algunas figuras requieren cotización, así que todavía no
                      hay un anticipo definitivo. Puedes continuar sin
                      comprobante: te confirmaremos el valor por WhatsApp.
                    </p>
                  ) : (
                    <div className="pago-monto">
                      <span>Anticipo a pagar (50 %)</span>
                      <strong>{dinero(Math.ceil(totalConocido / 2))}</strong>
                    </div>
                  )}

                  <label className="flujo-campo">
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
                  </label>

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
              {paso === 'envio' && (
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
                      <span>Ciudad</span>
                      <input
                        type="text"
                        value={envio.ciudad}
                        onChange={(e) => cambiarEnvio('ciudad', e.target.value)}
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
                        <option value="Otro">Otro</option>
                      </select>
                    </label>

                    <label>
                      <span>Dirección (número y nomenclatura)</span>
                      <input
                        type="text"
                        placeholder="Ej. Cra 7 #6B-30"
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
                      <span>Barrio</span>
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
              {paso === 'listo' && (
                <div className="flujo-listo">
                  <span className="flujo-check">✓</span>

                  <h4>¡Recibimos tu pedido!</h4>

                  {numeroPedido && (
                    <p className="flujo-nota">
                      Número de pedido: <strong>{numeroPedido}</strong>
                    </p>
                  )}

                  <p className="flujo-texto">
                    Guardamos tu pedido y tus datos de envío. Falta un último
                    paso: completa tu pedido por WhatsApp para confirmarlo
                    con nosotros.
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