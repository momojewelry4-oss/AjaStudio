import { useRef, useState } from 'react';
import { imagenUrl } from './imagenes';
import { PIEZAS } from './galeriaDatos';
import { DESTACADAS, MODELOS, TRANSFORMACIONES } from './transformacionesDatos';

const FILTROS = ['Todas','Personitas','Parejitas','Mascoticas','Creaciones','Accesorios'];
const POR_PAGINA = 9;
const casos = DESTACADAS.map(id => PIEZAS.find(p => p.id === id)).filter(Boolean);

// Todas las fotos de la galería quedan disponibles; las nuevas etapas se añaden
// con su descripción, sin duplicar las imágenes que ya existían.
function fotosDe(p) {
  const etapas = TRANSFORMACIONES[p.id] || [];
  return [
    ...etapas,
    ...p.fotos.filter(f => !etapas.some(e => e.foto === f))
      .map((foto, i) => ({ foto, etiqueta: `Otra vista · ${i+1}` }))
  ];
}

function Transformaciones({ onAbrir, onCrear }) {
  const [casoId, setCasoId] = useState(casos[0].id);
  const caso = casos.find(p => p.id === casoId);
  const etapas = TRANSFORMACIONES[caso.id].filter(e => !e.soloFicha);
  return <div className="aj-transform" id="transformaciones">
    <div className="aj-section-head aj-transform-head">
      <div><span className="aj-kicker">De una foto a tu mini</span><h2>El parecido está <em>en los detalles.</em></h2></div>
      <p>Conoce creaciones reales de nuestro taller: sus referencias, el resultado y fotos del tamaño cuando están disponibles.</p>
    </div>
    <div className="aj-transform-selector" role="group" aria-label="Elegir una transformación">
      {casos.map(p => <button type="button" key={p.id} aria-pressed={p.id===casoId} onClick={()=>setCasoId(p.id)}>{p.titulo}</button>)}
    </div>
    <div className="aj-transform-body">
      <div className="aj-transform-title"><h3>{caso.titulo}</h3><span>{caso.grupo}</span></div>
      <div className="aj-transform-grid" data-count={etapas.length}>
        {etapas.map(e => <button key={e.foto} type="button" className="aj-transform-stage" onClick={()=>onAbrir(caso,e.foto)} aria-label={`${caso.titulo}: ${e.etiqueta}, ampliar imagen`}>
          <div className="aj-transform-photo"><img src={imagenUrl(e.foto)} loading="lazy" alt={`${caso.titulo} · ${e.etiqueta}`}/><span className="aj-view" aria-hidden="true">+</span></div>
          <span className="aj-transform-label">{e.etiqueta}</span>
        </button>)}
      </div>
      <div className="aj-transform-actions">
        <button className="aj-outline" type="button" onClick={()=>onAbrir(caso)}>Ver todas sus fotos</button>
        <button className="aj-primary" type="button" onClick={()=>onCrear(caso.tipo||'personas',caso.estilo)}>Quiero mi mini ↗</button>
      </div>
    </div>
    <details className="aj-modelos">
      <summary>Así empieza el diseño digital</summary>
      <p>Dos ejemplos de nuestros modelos 3D, independientes de las figuras de arriba.</p>
      <div className="aj-modelos-grid">{MODELOS.map(e=><figure key={e.foto}><img src={imagenUrl(e.foto)} alt={e.etiqueta} loading="lazy"/><figcaption>{e.etiqueta}</figcaption></figure>)}</div>
    </details>
  </div>;
}

export default function Galeria({ onCrear }) {
  const [filtro, setFiltro] = useState('Todas');
  const [limite, setLimite] = useState(POR_PAGINA);
  const [seleccion, setSeleccion] = useState(null);
  const [toma, setToma] = useState(0);
  const dialogo = useRef(null);
  const lista = PIEZAS.filter(p => filtro === 'Todas' || p.grupo === filtro);
  const visibles = lista.slice(0, limite);
  const fotos = seleccion ? fotosDe(seleccion) : [];
  const foto = fotos[toma];
  function abrir(p, inicial = p.fotos[0]) {
    const indice = fotosDe(p).findIndex(f => f.foto === inicial);
    setSeleccion(p);
    setToma(Math.max(0,indice));
    dialogo.current?.showModal();
  }
  function mover(n) {
    const total = fotos.length || 1;
    setToma(i => (i + n + total) % total);
  }
  function cerrar() { dialogo.current?.close(); }
  return <section className="aj-section aj-gallery" id="galeria">
    <Transformaciones onAbrir={abrir} onCrear={onCrear}/>
    <div className="aj-section-head">
      <div><span className="aj-kicker">Galería de creaciones</span><h2>En pequeño, <em>todo cuenta.</em></h2></div>
      <p>Explora nuestras figuras y sus detalles desde diferentes ángulos.</p>
    </div>
    <div className="aj-filters" aria-label="Filtrar galería">
      {FILTROS.map(f=><button key={f} type="button" aria-pressed={filtro===f} onClick={()=>{setFiltro(f);setLimite(POR_PAGINA)}}>{f}</button>)}
    </div>
    <p className="aj-gallery-count" aria-live="polite">{lista.length} {lista.length===1?'creación':'creaciones'} · {lista.reduce((n,p)=>n+p.fotos.length,0)} fotografías de galería</p>
    <div className="aj-gallery-grid">
      {visibles.map(p=><button className="aj-gallery-card" type="button" key={p.id} onClick={()=>abrir(p)} aria-label={`Ver ${p.titulo}`}>
        <div className="aj-gallery-image"><img loading="lazy" src={imagenUrl(p.fotos[0])} alt={p.titulo}/><span className="aj-view">+</span></div>
        <span>{p.titulo}</span><small>{p.grupo}{p.fotos.length>1?` · ${p.fotos.length} fotos`:''}</small>
        {TRANSFORMACIONES[p.id]&&<small className="aj-card-process">Ver su proceso ↗</small>}
      </button>)}
    </div>
    {visibles.length<lista.length && <button className="aj-outline" type="button" onClick={()=>setLimite(n=>n+POR_PAGINA)}>Ver más creaciones ({lista.length-visibles.length})</button>}
    {visibles.length>POR_PAGINA && visibles.length===lista.length && <button className="aj-outline" type="button" onClick={()=>{setLimite(POR_PAGINA);document.getElementById('galeria')?.scrollIntoView({block:'start',behavior:'smooth'})}}>Mostrar menos</button>}
    <dialog ref={dialogo} className="aj-lightbox" aria-label="Detalle de figura" onClose={()=>{setSeleccion(null);setToma(0)}} onClick={e=>{if(e.target===e.currentTarget)cerrar()}} onKeyDown={e=>{if(e.key==='ArrowRight')mover(1);if(e.key==='ArrowLeft')mover(-1)}}>
      {seleccion && foto && <div className="aj-lightbox-inner">
        <button type="button" className="aj-close" onClick={cerrar} aria-label="Cerrar galería">×</button>
        <img src={imagenUrl(foto.foto)} alt={`${seleccion.titulo} · ${foto.etiqueta}`}/>
        <div className="aj-lightbox-info">
          <span className="aj-kicker">{seleccion.grupo}</span><h3>{seleccion.titulo}</h3>
          {TRANSFORMACIONES[seleccion.id]&&<div className="aj-lightbox-stage" aria-live="polite">{foto.etiqueta}</div>}
          {TRANSFORMACIONES[seleccion.id]&&<div className="aj-stage-links" role="group" aria-label="Etapas disponibles">
            {TRANSFORMACIONES[seleccion.id].map(e=><button type="button" key={e.foto} aria-pressed={foto.foto===e.foto} onClick={()=>setToma(fotos.findIndex(f=>f.foto===e.foto))}>{e.etiqueta}</button>)}
          </div>}
          {fotos.length>1 && <>
            <div className="aj-gallery-nav"><button type="button" onClick={()=>mover(-1)} aria-label="Imagen anterior">←</button><span aria-live="polite">Foto {toma+1} de {fotos.length}</span><button type="button" onClick={()=>mover(1)} aria-label="Imagen siguiente">→</button></div>
            <div className="aj-gallery-thumbs" aria-label="Fotos de esta creación">{fotos.map((f,i)=><button key={f.foto} type="button" title={f.etiqueta} aria-label={`Ver ${f.etiqueta}`} aria-pressed={toma===i} onClick={()=>setToma(i)}><img src={imagenUrl(f.foto)} loading="lazy" alt=""/></button>)}</div>
          </>}
          <button className="aj-primary" type="button" onClick={()=>{cerrar();onCrear(seleccion.tipo||'personas',seleccion.estilo)}}>{seleccion.grupo==='Accesorios'?'Crear mi pedido con llavero':'Quiero crear mi mini'} ↗</button>
        </div>
      </div>}
    </dialog>
  </section>;
}
