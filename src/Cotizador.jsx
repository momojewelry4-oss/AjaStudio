import { useEffect, useState } from 'react';
import './Cotizador.css';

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
//   ¡CAMBIA ESTE NÚMERO POR EL TUYO ANTES DE PUBLICAR!
// CLOUDINARY: donde se guardan las fotos que sube el cliente.
// SHEETS_URL: dirección de tu Google Apps Script (termina en /exec).
//   Ahí se guarda cada pedido en tu hoja de cálculo.
// ─────────────────────────────────────────────
const WHATSAPP = '573202651103';
const CLOUDINARY_CLOUD = 'h1zf8njp';
const CLOUDINARY_PRESET = 'wfapi1pq';
const SHEETS_URL = 'https://script.google.com/macros/s/AKfycbyUgCgpTFQCg6hOeSTioFLHsIbyYtfKmt6zcz5-IUoGQtp03_aHv-gs3z0rePdkuBnUdA/exec';

// Sube una foto a Cloudinary y devuelve el enlace
async function subirFoto(archivo) {
  const form = new FormData();
  form.append('file', archivo);
  form.append('upload_preset', CLOUDINARY_PRESET);
  form.append('folder', 'aja-pedidos');

  const respuesta = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`,
    { method: 'POST', body: form }
  );

  if (!respuesta.ok) throw new Error('No se pudo subir la foto');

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
  material: 'cordon',
  color: '',
  herraje: 'Plateado',
  forma: 'Circular',
});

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
  const [conBase, setConBase] = useState(true);

  // DESCRIPCIÓN Y FOTOGRAFÍAS
  const [descripcion, setDescripcion] = useState('');
  const [fotos, setFotos] = useState([]);

  // CARRITO Y MENSAJES
  const [carrito, setCarrito] = useState([]);
  const [mensaje, setMensaje] = useState('');

  // DATOS DEL CLIENTE
  const [cliente, setCliente] = useState({ nombre: '', celular: '', ciudad: '' });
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
    setConBase(true);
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
        const cambiado = { ...llavero, [campo]: valor };
        if (campo === 'material') cambiado.color = '';
        return cambiado;
      })
    );
  }

  // AGREGAR PRODUCTO
  function agregarAlCarrito() {
    setMensaje('');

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

      const sinColor = llaveros.findIndex((l) => !l.color.trim());
      if (sinColor !== -1) {
        setMensaje(`Indica el color del llavero ${sinColor + 1}.`);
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
            color: l.color.trim(),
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

  // TEXTO DEL PEDIDO (se usa para WhatsApp y para Google Sheets)
  // fotosPorProducto: enlaces de las fotos ya subidas, por producto
  function construirDetalle(fotosPorProducto = {}) {
    return carrito
      .map((p, i) => {
        const lineas = [
          `${i + 1}. ${p.nombreTipo}${p.subcategoria ? ` · ${p.subcategoria}` : ''}`,
          `   ${p.medida || `Talla ${p.talla}`} · ${p.cantidad} figura(s): ${
            p.precioFigura === null ? 'por cotizar' : dinero(p.precioFigura)
          }`,
          `   ${p.base ? 'Con base circular negra' : 'Sin base'}`,
        ];

        p.llaveros.forEach((l, n) => {
          lineas.push(
            `   Llavero ${n + 1}: "${l.nombre}" · ${
              l.material === 'cordon' ? 'cordón' : 'cinta'
            } ${l.color} · herraje ${l.herraje.toLowerCase()}${
              l.forma ? ` · ${l.forma.toLowerCase()}` : ''
            }: ${dinero(PRECIOS.llavero)}`
          );
        });

        if (p.descripcion) lineas.push(`   Detalles: ${p.descripcion}`);

        const urls = fotosPorProducto[p.id] || [];
        if (urls.length) {
          lineas.push(`   Fotos de referencia:`);
          urls.forEach((url) => lineas.push(`   ${url}`));
        } else if (p.fotos.length) {
          lineas.push(`   ${p.fotos.length} foto(s) de referencia (las envío por aquí)`);
        }

        return lineas.join('\n');
      })
      .join('\n\n');
  }

  function construirMensaje(fotosPorProducto = {}) {
    const total = carritoTieneCotizacion
      ? `Valores conocidos: ${dinero(totalConocido)} (hay figuras por cotizar)`
      : `Total: ${dinero(totalConocido)}\nAnticipo (50 %): ${dinero(
          Math.ceil(totalConocido / 2)
        )}`;

    return [
      '¡Hola, Ajá Studio! Quiero hacer este pedido:',
      '',
      construirDetalle(fotosPorProducto),
      '',
      total,
      '',
      `Nombre: ${cliente.nombre}`,
      `Celular: ${cliente.celular}`,
      `Ciudad: ${cliente.ciudad}`,
    ].join('\n');
  }

  // ENVIAR PEDIDO: sube las fotos a Cloudinary, guarda el pedido en
  // Google Sheets y abre WhatsApp con el pedido
  async function enviarPedido() {
    if (enviando) return;
    setEstadoEnvio('');

    if (!cliente.nombre.trim() || !cliente.celular.trim() || !cliente.ciudad.trim()) {
      setEstadoEnvio('Completa tu nombre, celular y ciudad para enviar el pedido.');
      return;
    }

    setEnviando(true);

    // Abrir la pestaña de WhatsApp primero para que el navegador no la bloquee
    const ventana = window.open('', '_blank');

    // 1. Subir las fotos a Cloudinary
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

    // 2. Guardar el pedido en Google Sheets
        await guardarPedido({
      nombre: cliente.nombre,
      celular: cliente.celular,
      ciudad: cliente.ciudad,
      total: totalConocido,
      porCotizar: carritoTieneCotizacion,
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
          material: l.material === 'cordon' ? 'cordón' : 'cinta',
          color: l.color,
          herraje: l.herraje,
          forma: l.forma,
        })),
        fotos: fotosPorProducto[p.id] || [],
      })),
    });

    // 3. Abrir WhatsApp con el pedido (incluye los enlaces de las fotos)
    const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
      construirMensaje(fotosPorProducto)
    )}`;

    if (ventana) ventana.location.href = url;
    else window.location.href = url;

    setEnviando(false);

    setEstadoEnvio(
      fotosFallidas > 0
        ? `Algunas fotos (${fotosFallidas}) no se pudieron subir. Termina el mensaje en WhatsApp y adjúntalas ahí.`
        : '¡Listo! Termina de enviar el mensaje en WhatsApp.'
    );
  }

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
          <label className="incluye-base">
            <input
              type="checkbox"
              checked={conBase}
              onChange={(e) => setConBase(e.target.checked)}
            />

            <div>
              <strong>Quiero la base circular negra</strong>
              <p>Es opcional y no tiene costo adicional.</p>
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

          <label className="opcion-checkbox">
            <input
              type="checkbox"
              checked={conLlavero}
              onChange={(e) => activarLlavero(e.target.checked)}
            />

            <span>
              <strong>Quiero agregar llaveros personalizados</strong>
              <small>{dinero(PRECIOS.llavero)} cada llavero</small>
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
                      Nombre para las letras plateadas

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
                      Tipo de material

                      <select
                        value={llavero.material}
                        onChange={(e) =>
                          cambiarLlavero(llavero.id, 'material', e.target.value)
                        }
                      >
                        <option value="cordon">Cordón · 13 colores</option>
                        <option value="cinta">Cinta · 6 colores</option>
                      </select>
                    </label>

                    <label>
                      Color elegido

                      <input
                        type="text"
                        value={llavero.color}
                        onChange={(e) =>
                          cambiarLlavero(llavero.id, 'color', e.target.value)
                        }
                        placeholder="Escribe el color"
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
                Puedes elegir entre 13 colores de cordón o 6 colores
                de cinta. Las letras son plateadas y los herrajes
                pueden ser plateados o dorados.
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

                    <button
                      type="button"
                      onClick={() => eliminarDelCarrito(producto.id)}
                      aria-label="Eliminar producto"
                    >
                      Quitar
                    </button>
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
                        {llavero.material === 'cordon' ? 'cordón' : 'cinta'}{' '}
                        {llavero.color} · {llavero.herraje.toLowerCase()}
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

              {/* DATOS Y ENVÍO DEL PEDIDO */}
              <div className="pedido-datos">
                <span className="eyebrow">TUS DATOS</span>

                <input
                  type="text"
                  placeholder="Tu nombre"
                  value={cliente.nombre}
                  onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })}
                />

                <input
                  type="tel"
                  placeholder="Tu celular"
                  value={cliente.celular}
                  onChange={(e) => setCliente({ ...cliente, celular: e.target.value })}
                />

                <input
                  type="text"
                  placeholder="Ciudad de envío"
                  value={cliente.ciudad}
                  onChange={(e) => setCliente({ ...cliente, ciudad: e.target.value })}
                />

                <button
                  type="button"
                  className="pedido-enviar"
                  onClick={enviarPedido}
                  disabled={enviando}
                >
                  {enviando ? 'Enviando…' : 'Enviar pedido por WhatsApp ↗'}
                </button>

                {estadoEnvio && (
                  <p className="pedido-estado" role="status">{estadoEnvio}</p>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

export default Cotizador;