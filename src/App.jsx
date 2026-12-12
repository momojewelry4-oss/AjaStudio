import { useEffect, useRef, useState } from 'react';
import './App.css';
import './Redes.css';
import Cotizador from './Cotizador';

// Ruta base de la página (necesaria para publicar en GitHub Pages)
const BASE = import.meta.env.BASE_URL;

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
const FOTO_PORTADA = `${BASE}images/portada-nueva.webp`;

// ─────────────────────────────────────────────
// ✏️ AVISO PROMOCIONAL DE ARRIBA  ←←← CAMBIA AQUÍ
// Cuando termine la promoción, pon PROMO_ACTIVA = false
// y la franja desaparece sola.
// ─────────────────────────────────────────────
const PROMO_ACTIVA = true;
const PROMO_TEXTO =
  '🚚 Envíos gratis hasta el 31 de diciembre · ¡Aprovecha y compra con los precios de este año!';

// Nombre del estilo "pareja + mascota" (debe ser igual en toda la página)
const ESTILO_PAREJA_MASCOTA = 'Pareja y mascotica';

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
    imagen: `${BASE}images/persona-azul.webp`,
    alt: 'Figura personalizada de una persona',
    color: 'ln-rosa',
    precio:
      'Individual desde $75.000 · Parejitas desde $130.000 · Pareja y mascotica desde $165.000',
    descripcion:
      'Creamos una figura inspirada en esa persona especial, en una pareja, o en una pareja con su mascotica. Tú eliges el tamaño en centímetros. Comparte tus fotografías y cuéntanos cómo quieres que la representemos.',
    etiqueta: 'QUÉ INCLUYE',
    incluye: ['Desde 7.5 cm', 'Tú eliges los cm', 'Pintada a mano', 'Envío incluido', 'Entrega en 7 días hábiles'],
    tipoCotizador: 'personas',
    boton: 'Quiero la mía ↗',
  },
  {
    id: 'mascotas',
    numero: '02 · MASCOTAS',
    categoria: 'Mascotas',
    titulo: 'Ellos, pero mini',
    subtitulo: 'Tu compañero de siempre, en mini.',
    imagen: `${BASE}images/mascota-pug.webp`,
    alt: 'Figura personalizada de una mascota',
    color: 'ln-verde',
    precio: 'Desde $50.000',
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
    imagen: `${BASE}images/personalizado-nuevo.webp`,
    alt: 'Figura de una creación especial',
    color: 'ln-amarillo',
    precio: '12 cm · 1 figura $120.000 · 2 figuras $200.000',
    descripcion:
      '¿Tienes una idea que no encaja en nuestras otras líneas? Cuéntanos qué imaginas y creemos algo especial.',
    etiqueta: 'CREA DESDE CERO',
    incluye: ['Personajes especiales', 'Medidas a tu gusto', 'Envío incluido', 'Entrega en 9 a 11 días hábiles'],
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
    precio: 'Desde $75.000',
    foto: 'estilo-individual.webp',
    color: 'ln-rosa',
  },
  {
    nombre: 'Parejitas',
    descripcion: 'Dos personas, juntas en mini.',
    precio: 'Desde $130.000',
    foto: 'estilo-parejitas.webp',
    color: 'ln-verde',
  },
  {
    // La foto de este estilo es: public/images/estilo-pareja-mascotica.webp
    // Mientras no la subas, se muestra la foto de "Parejitas".
    nombre: ESTILO_PAREJA_MASCOTA,
    descripcion: 'Dos personas y su mascota.',
    precio: 'Desde $165.000',
    foto: 'estilo-pareja-mascotica.webp',
    color: 'ln-amarillo',
  },
];

const ESTILOS_MASCOTA = [
  {
    nombre: 'Bonitos y Gorditos',
    descripcion: 'Tiernos y redonditos.',
    precio: '$55.000 · 5.5 cm',
    foto: 'estilo-gorditos.webp',
    color: 'ln-rosa',
  },
  {
    nombre: 'Realistas',
    descripcion: 'Fieles a tu mascota.',
    precio: 'Desde $50.000 · 5 cm',
    foto: 'estilo-realistas.webp',
    color: 'ln-verde',
  },
  {
    nombre: 'Cabezoncitos',
    descripcion: 'Cabezas grandes, mucho carácter.',
    precio: '$50.000 · 5 cm',
    foto: 'estilo-cabezoncitos.webp',
    color: 'ln-amarillo',
  },
];

// Qué líneas tienen estilos para elegir
const ESTILOS_POR_LINEA = {
  personas: ESTILOS_PERSONA,
  mascotas: ESTILOS_MASCOTA,
};

const TITULO_ESTILOS = {
  personas: 'ELIGE: INDIVIDUAL, PAREJITAS O PAREJA Y MASCOTICA',
  mascotas: 'ELIGE EL ESTILO DE TU MASCOTA',
};

function App() {
  // Selección que se enviará al cotizador
  const [tipoCotizador, setTipoCotizador] = useState('personalizada');

  const [subcategoriaCotizador, setSubcategoriaCotizador] = useState('');

  // ¿El cotizador debe abrirse con la mascotica marcada?
  const [mascotaCotizador, setMascotaCotizador] = useState(false);

  // Permite saber cuándo el cliente selecciona una línea
  const [seleccionCotizador, setSeleccionCotizador] = useState(0);

  // Controla qué línea está seleccionada
  const [lineaAbierta, setLineaAbierta] = useState(null);

  // Estilo elegido en el detalle de cada línea
  const [estilos, setEstilos] = useState({
    personas: 'Individual',
    mascotas: 'Bonitos y Gorditos',
  });

  // Referencia al panel de detalle para desplazarse hasta él
  const detalleRef = useRef(null);

  useEffect(() => {
    if (lineaAbierta && detalleRef.current) {
      detalleRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [lineaAbierta]);

  // El cotizador permanece oculto hasta que eligen "Quiero la mía"
  const [cotizadorVisible, setCotizadorVisible] = useState(false);

  // Abre el cotizador con la categoría y subcategoría elegidas
  function abrirCotizador(tipo, subcategoria = '', conMascota = false) {
    setTipoCotizador(tipo);
    setSubcategoriaCotizador(subcategoria);
    setMascotaCotizador(conMascota);
    setCotizadorVisible(true);
    setSeleccionCotizador((actual) => actual + 1);
  }

  // Botón "Hacer un pedido" de la barra superior:
  // lleva directo al cotizador (lo abre si todavía está oculto)
  function irAlCotizador(e) {
    e.preventDefault();

    if (cotizadorVisible) {
      // Ya está abierto: solo bajamos hasta él (sin borrar lo que lleven)
      document
        .getElementById('cotizador')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      abrirCotizador('personas', 'Individual');
    }
  }

  // Cuando se abre el cotizador, bajar hasta él
  useEffect(() => {
    if (seleccionCotizador === 0) return;

    requestAnimationFrame(() => {
      document
        .getElementById('cotizador')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [seleccionCotizador]);

  // Abre o cierra una tarjeta
  function alternarLinea(linea) {
    setLineaAbierta((actual) => (actual === linea ? null : linea));
  }

  return (
    <main>
      {/* AVISO PROMOCIONAL (envíos gratis) */}
      {PROMO_ACTIVA && (
        <div
          className="announcement"
          style={{
            background: 'var(--yellow)',
            color: 'var(--burgundy)',
            fontWeight: 700,
          }}
        >
          {PROMO_TEXTO}
        </div>
      )}

      {/* FRANJA SUPERIOR */}
      <div className="announcement">
        Pequeñas figuras, grandes historias ✳ Hechas para ti.
      </div>

      {/* NAVEGACIÓN */}
      <header className="navbar">
        <a className="brand" href="#inicio">
          ajá<span>STUDIO</span>
        </a>

        <nav>
          <a href="#inicio">Inicio</a>
          <a href="#colecciones">Colecciones</a>
          <a href="#productos">Nuestras líneas</a>
          <a href="#nosotros">El estudio</a>
          <a href="#como-pedir">Cómo pedir</a>
        </nav>

        {/* Lleva directamente al cotizador */}
        <a className="nav-button" href="#cotizador" onClick={irAlCotizador}>
          Hacer un pedido ↗
        </a>
      </header>

      {/* PORTADA */}
      <section className="hero" id="inicio">
        <div className="hero-copy">
          <span className="eyebrow">
            OBJETOS CON PERSONALIDAD · AJÁ STUDIO
          </span>

          <h1>
            Pequeñas figuras,
            <br />
            <em>grandes historias.</em>
          </h1>

          <p>
            Convertimos personas, mascotas y personajes especiales
            en pequeñas figuras impresas en 3D y pintadas a mano.
          </p>

          <div className="hero-actions">
            <a className="button button-dark" href="#productos">
              Descubrir nuestras líneas ↗
            </a>

            <a className="button button-light" href="#como-pedir">
              ¿Cómo pedir?
            </a>
          </div>

          <div className="hero-note">
            ✳ Hecho con cuidado, pintado a mano y pensado para ti.
          </div>
        </div>

        <div className="hero-art">
          <span className="flower flower-one">✿</span>
          <span className="flower flower-two">✿</span>

          <div className="art-card art-card-back">
            <span>HECHO A MANO</span>
            <div>♡</div>
          </div>

          <div className="art-card art-card-front">
            {/* FIGURITA DE UNA PERSONITA (reemplaza al conejo) */}
            <img
              className="character-img"
              src={FOTO_PORTADA}
              alt="Figurita de una persona hecha por Ajá Studio"
            />
            <span>UNA PIEZA ESPECIAL</span>
            <strong>Tu historia, en miniatura.</strong>
          </div>

          <span className="art-caption">
            Piezas que cuentan historias.
          </span>
        </div>
      </section>

      {/* CARACTERÍSTICAS */}
      <section className="qualities">
        <div><span>✳</span> Impresión 3D en PLA</div>
        <div><span>✿</span> Pintadas a mano</div>
        <div><span>♡</span> Hechas especialmente para ti</div>
      </section>

      {/* INTRODUCCIÓN A LAS COLECCIONES */}
      <section className="section" id="colecciones">
        <div className="section-heading">
          <div>
            <span className="eyebrow">ENCUENTRA TU MINI</span>
            <h2>Un mundo de pequeñas cosas.</h2>
          </div>

          <p>
            Cada figura tiene su propia historia.
            Descubre nuestras líneas y encuentra la que más te representa.
          </p>
        </div>
      </section>

      {/* NUESTRAS LÍNEAS */}
      <section className="ln-section" id="productos">
        <div className="section-heading">
          <div>
            <span className="eyebrow">DESCUBRE AJÁ STUDIO</span>
            <h2>Nuestras líneas.</h2>
          </div>

          <p>
            Escoge una línea para conocer sus posibilidades
            y comenzar a personalizar tu figura.
          </p>
        </div>

        {/* TARJETAS PRINCIPALES */}
        <div className="ln-grid">
          {LINEAS.map((linea) => (
            <button
              type="button"
              key={linea.id}
              className={`ln-card ${lineaAbierta === linea.id ? 'activa' : ''}`}
              onClick={() => alternarLinea(linea.id)}
              aria-expanded={lineaAbierta === linea.id}
            >
              <div className={`ln-img ${linea.color}`}>
                <img src={linea.imagen} alt={linea.alt} />
              </div>

              <span className="ln-num">{linea.numero}</span>

              <div className="ln-info">
                <div>
                  <h3>{linea.titulo}</h3>
                  <p>{linea.subtitulo}</p>
                </div>

                <span className="ln-flecha">
                  {lineaAbierta === linea.id ? '−' : '↗'}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* DETALLE DE LA LÍNEA SELECCIONADA */}
        {LINEAS.filter((linea) => linea.id === lineaAbierta).map((linea) => {
          const listaEstilos = ESTILOS_POR_LINEA[linea.id];

          return (
            <div className="ln-detalle" ref={detalleRef} key={linea.id}>
              <div className={`ln-detalle-img ${linea.color}`}>
                <img src={linea.imagen} alt={linea.alt} />
              </div>

              <div className="ln-detalle-info">
                <span className="ln-ruta">
                  Nuestras líneas / <strong>{linea.categoria}</strong>
                </span>

                <h3>{linea.titulo}</h3>
                <span className="ln-precio">{linea.precio}</span>

                <p>{linea.descripcion}</p>

                {/* ESTILOS CON FOTO (personas y mascotas) */}
                {listaEstilos && (
                  <>
                    <span className="ln-label">{TITULO_ESTILOS[linea.id]}</span>

                    <div
                      className={`ln-estilos ${listaEstilos.length === 2 ? 'dos' : ''}`}
                      role="radiogroup"
                      aria-label={TITULO_ESTILOS[linea.id]}
                    >
                      {listaEstilos.map((estilo) => (
                        <button
                          type="button"
                          key={estilo.nombre}
                          role="radio"
                          aria-checked={estilos[linea.id] === estilo.nombre}
                          className={`ln-estilo ${estilo.color} ${estilos[linea.id] === estilo.nombre ? 'activo' : ''}`}
                          onClick={() =>
                            setEstilos((actual) => ({
                              ...actual,
                              [linea.id]: estilo.nombre,
                            }))
                          }
                        >
                          <img
                            className="ln-estilo-foto"
                            src={`${BASE}images/${estilo.foto}`}
                            alt={estilo.nombre}
                            loading="lazy"
                            onError={(e) => {
                              // Si la foto todavía no existe, usa la de "Parejitas"
                              if (!e.currentTarget.dataset.respaldo) {
                                e.currentTarget.dataset.respaldo = '1';
                                e.currentTarget.src = `${BASE}images/estilo-parejitas.webp`;
                              }
                            }}
                          />
                          <strong>{estilo.nombre}</strong>
                          <small>{estilo.descripcion}</small>
                          <span className="ln-estilo-precio">{estilo.precio}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {/* QUÉ INCLUYE (si la línea lo tiene) */}
                {linea.incluye && (
                  <>
                    <span className="ln-label">{linea.etiqueta}</span>

                    <ul className="ln-chips">
                      {linea.incluye.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}

                <div className="ln-acciones">
                  <a
                    href="#cotizador"
                    className="button button-dark"
                    onClick={(e) => {
                      e.preventDefault();

                      const estiloElegido = listaEstilos ? estilos[linea.id] : '';

                      // "Pareja y mascotica" abre el cotizador en Parejitas
                      // con la mascotica ya marcada.
                      if (
                        linea.id === 'personas' &&
                        estiloElegido === ESTILO_PAREJA_MASCOTA
                      ) {
                        abrirCotizador('personas', 'Parejitas', true);
                      } else {
                        abrirCotizador(linea.tipoCotizador, estiloElegido);
                      }
                    }}
                  >
                    {/* TEXTO DEL BOTÓN: cámbialo aquí si quieres */}
                    Quiero la mía ↗
                  </a>

                  <a href="#como-pedir" className="button button-light">
                    ¿Cómo pedir?
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* COTIZADOR (solo aparece al dar clic en "Quiero la mía" o "Hacer un pedido") */}
      {cotizadorVisible && (
        <Cotizador
          tipoInicial={tipoCotizador}
          subcategoriaInicial={subcategoriaCotizador}
          mascotaInicial={mascotaCotizador}
          seleccionId={seleccionCotizador}
        />
      )}

      {/* SOBRE AJÁ STUDIO */}
      <section className="about" id="nosotros">
        <div className="about-decoration">✿</div>

        <div>
          <span className="eyebrow">UN POQUITO DE AJÁ</span>
          <h2>Lo especial está en los detalles.</h2>

          <p>
            Cada figura comienza con una idea y termina siendo
            una pequeña pieza hecha para conservar momentos,
            personas y compañeros especiales.
          </p>

          <a href="#productos" className="button button-dark">
            Descubre nuestras líneas ↗
          </a>
        </div>

        <div className="about-stamp">
          <span>AJÁ</span>
          <small>STUDIO</small>
          <span className="stamp-flower">✿</span>
        </div>
      </section>

      {/* CÓMO PEDIR */}
      <section className="order-section" id="como-pedir">
        <span className="eyebrow">ASÍ DE FÁCIL</span>
        <h2>Tu figura empieza con una idea.</h2>

        <div className="steps">
          <div>
            <span>01</span>
            <h3>Cotización y anticipo</h3>
            <p>
              Definimos la figura y realizas el anticipo del 50%.
            </p>
          </div>

          <div>
            <span>02</span>
            <h3>Diseño y creación</h3>
            <p>
              Imprimimos, pintamos y terminamos tu figura a mano.
            </p>
          </div>

          <div>
            <span>03</span>
            <h3>Saldo restante</h3>
            <p>
              Cuando está lista, realizas el pago restante del 50%.
            </p>
          </div>

          <div>
            <span>04</span>
            <h3>Empaque y envío</h3>
            <p>
              Preparamos tu pedido para que llegue hasta ti.
            </p>
          </div>
        </div>

        <a href="#productos" className="button button-dark">
          Comenzar mi pedido ↗
        </a>
      </section>

      {/* PIE DE PÁGINA */}
      <footer className="footer">
        <a className="brand footer-brand" href="#inicio">
          ajá<span>STUDIO</span>
        </a>

        <p>Pequeñas figuras, grandes historias. ♡</p>

        <div className="redes-sociales">
          <a
            href={INSTAGRAM}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram de Ajá Studio"
          >
            <IconoInstagram />
          </a>

          <a
            href={TIKTOK}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="TikTok de Ajá Studio"
          >
            <IconoTikTok />
          </a>
        </div>

        <span>© 2026 Ajá Studio</span>
      </footer>

      {/* BOTÓN FLOTANTE DE WHATSAPP */}
      <a
        className="whatsapp-flotante"
        href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(MENSAJE_HABLEMOS)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Hablemos por WhatsApp"
      >
        <IconoWhatsApp />
        Hablemos
      </a>
    </main>
  );
}

export default App;