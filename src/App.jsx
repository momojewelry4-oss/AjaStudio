import { useEffect, useRef, useState } from 'react';
import './App.css';
import Cotizador from './Cotizador';

// Ruta base de la página (necesaria para publicar en GitHub Pages)
const BASE = import.meta.env.BASE_URL;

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
    precio: 'Talla S $75.000 · Talla M $83.000',
    descripcion:
      'Creamos una figura inspirada en esa persona especial. Comparte tus fotografías y cuéntanos cómo quieres que la representemos.',
    etiqueta: 'QUÉ INCLUYE',
    incluye: ['S · 7.5 cm', 'M · 9 cm', 'Pintada a mano', 'Envío incluido', 'Entrega en 6 días hábiles'],
    tipoCotizador: 'personas',
    boton: 'Cotizar mi figura ↗',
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
    imagen: `${BASE}images/garfield.webp`,
    alt: 'Figura de una creación especial',
    color: 'ln-amarillo',
    precio: '12 cm · 1 figura $120.000 · 2 figuras $200.000',
    descripcion:
      '¿Tienes una idea que no encaja en nuestras otras líneas? Cuéntanos qué imaginas y creemos algo especial.',
    etiqueta: 'CREA DESDE CERO',
    incluye: ['Personajes especiales', 'Medidas a tu gusto', 'Envío incluido', 'Entrega en 8 a 10 días hábiles'],
    tipoCotizador: 'personalizada',
    boton: 'Cotizar mi idea ↗',
  },
];

const ESTILOS_MASCOTA = [
  { nombre: 'Bonitos y Gorditos', descripcion: 'Tiernos y redonditos.', precio: '$55.000 · 5.5 cm', icono: '♡', color: 'ln-rosa' },
  { nombre: 'Realistas', descripcion: 'Fieles a tu mascota.', precio: 'Desde $50.000', icono: '✿', color: 'ln-verde' },
  { nombre: 'Cabezoncitos', descripcion: 'Cabezas grandes, mucho carácter.', precio: '$50.000 · 5 cm', icono: '✳', color: 'ln-amarillo' },
];

function App() {
  // Selección que se enviará al cotizador
  const [tipoCotizador, setTipoCotizador] = useState('personalizada');

  const [subcategoriaCotizador, setSubcategoriaCotizador] = useState(
    'Bonitos y Gorditos'
  );

  // Permite saber cuándo el cliente selecciona una línea
  const [seleccionCotizador, setSeleccionCotizador] = useState(0);

  // Controla qué línea está seleccionada
  const [lineaAbierta, setLineaAbierta] = useState(null);

  // Estilo de mascota elegido en el detalle
  const [estiloMascota, setEstiloMascota] = useState('Bonitos y Gorditos');

  // Referencia al panel de detalle para desplazarse hasta él
  const detalleRef = useRef(null);

  useEffect(() => {
    if (lineaAbierta && detalleRef.current) {
      detalleRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [lineaAbierta]);

  // El cotizador permanece oculto hasta que eligen "Cotizar"
  const [cotizadorVisible, setCotizadorVisible] = useState(false);

  // Abre el cotizador con la categoría y subcategoría elegidas
  function abrirCotizador(
    tipo,
    subcategoria = 'Bonitos y Gorditos'
  ) {
    setTipoCotizador(tipo);
    setSubcategoriaCotizador(subcategoria);
    setCotizadorVisible(true);
    setSeleccionCotizador((actual) => actual + 1);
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
    setLineaAbierta((actual) => actual === linea ? null : linea);
  }

  return (
    <main>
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

        <a
          className="nav-button"
          href="#productos"
        >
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
            <div className="character">🐰</div>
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
        {LINEAS.filter((linea) => linea.id === lineaAbierta).map((linea) => (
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

              {linea.id === 'mascotas' ? (
                <>
                  <span className="ln-label">ELIGE EL ESTILO DE TU MASCOTA</span>

                  <div className="ln-estilos" role="radiogroup">
                    {ESTILOS_MASCOTA.map((estilo) => (
                      <button
                        type="button"
                        key={estilo.nombre}
                        role="radio"
                        aria-checked={estiloMascota === estilo.nombre}
                        className={`ln-estilo ${estilo.color} ${estiloMascota === estilo.nombre ? 'activo' : ''}`}
                        onClick={() => setEstiloMascota(estilo.nombre)}
                      >
                        <span className="ln-estilo-icono">{estilo.icono}</span>
                        <strong>{estilo.nombre}</strong>
                        <small>{estilo.descripcion}</small>
                        <span className="ln-estilo-precio">{estilo.precio}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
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
                  onClick={(e) =>
                    e.preventDefault() ||
                    abrirCotizador(
                      linea.tipoCotizador,
                      linea.id === 'mascotas' ? estiloMascota : undefined
                    )
                  }
                >
                  {linea.id === 'mascotas'
                    ? `Cotizar ${estiloMascota} ↗`
                    : linea.boton}
                </a>

                <a href="#como-pedir" className="button button-light">
                  ¿Cómo pedir?
                </a>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* COTIZADOR (solo aparece al dar clic en "Cotizar") */}
      {cotizadorVisible && (
      <Cotizador
        tipoInicial={tipoCotizador}
        subcategoriaInicial={subcategoriaCotizador}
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

        <a
          href="#productos"
          className="button button-dark"
        >
          Comenzar mi pedido ↗
        </a>
      </section>

      {/* PIE DE PÁGINA */}
      <footer className="footer">
        <a className="brand footer-brand" href="#inicio">
          ajá<span>STUDIO</span>
        </a>

        <p>Pequeñas figuras, grandes historias. ♡</p>
        <span>© 2026 Ajá Studio</span>
      </footer>
    </main>
  );
}

export default App;