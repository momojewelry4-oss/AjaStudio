import { useRef, useState } from 'react';
import { imagenUrl } from './imagenes';
import { PIEZAS } from './galeriaDatos';

const FILTROS = ['Todas','Personitas','Parejitas','Mascoticas','Creaciones','Accesorios'];
const POR_PAGINA = 9;

export default function Galeria({ onCrear }) {
  const [filtro, setFiltro] = useState('Todas');
  const [limite, setLimite] = useState(POR_PAGINA);
  const [seleccion, setSeleccion] = useState(null);
  const [toma, setToma] = useState(0);
  const dialogo = useRef(null);
  const lista = PIEZAS.filter(p => filtro === 'Todas' || p.grupo === filtro);
  const visibles = lista.slice(0, limite);
  const foto = seleccion?.fotos[toma];
  function abrir(p) {
    setSeleccion(p);
    setToma(0);
    dialogo.current?.showModal();
  }
  function mover(n) {
    const total = seleccion?.fotos.length || 1;
    setToma(i => (i + n + total) % total);
  }
  function cerrar() { dialogo.current?.close(); }
  return <section className="aj-section aj-gallery" id="galeria">
    <div className="aj-section-head">
      <div><span className="aj-kicker">Galería de creaciones</span><h2>En pequeño, <em>todo cuenta.</em></h2></div>
      <p>Explora nuestras figuras y sus detalles desde diferentes ángulos.</p>
    </div>
    <div className="aj-filters" aria-label="Filtrar galería">
      {FILTROS.map(f=><button key={f} type="button" aria-pressed={filtro===f} onClick={()=>{setFiltro(f);setLimite(POR_PAGINA)}}>{f}</button>)}
    </div>
    <p className="aj-gallery-count" aria-live="polite">{lista.length} {lista.length===1?'creación':'creaciones'} · {lista.reduce((n,p)=>n+p.fotos.length,0)} fotografías</p>
    <div className="aj-gallery-grid">
      {visibles.map(p=><button className="aj-gallery-card" type="button" key={p.id} onClick={()=>abrir(p)} aria-label={`Ver ${p.titulo}`}>
        <div className="aj-gallery-image"><img loading="lazy" src={imagenUrl(p.fotos[0])} alt={p.titulo}/><span className="aj-view">+</span></div>
        <span>{p.titulo}</span><small>{p.grupo}{p.fotos.length>1?` · ${p.fotos.length} fotos`:''}</small>
      </button>)}
    </div>
    {visibles.length<lista.length && <button className="aj-outline" type="button" onClick={()=>setLimite(n=>n+POR_PAGINA)}>Ver más creaciones ({lista.length-visibles.length})</button>}
    {visibles.length>POR_PAGINA && visibles.length===lista.length && <button className="aj-outline" type="button" onClick={()=>{setLimite(POR_PAGINA);document.getElementById('galeria')?.scrollIntoView({block:'start',behavior:'smooth'})}}>Mostrar menos</button>}
    <dialog ref={dialogo} className="aj-lightbox" aria-label="Detalle de figura" onClose={()=>{setSeleccion(null);setToma(0)}} onClick={e=>{if(e.target===e.currentTarget)cerrar()}} onKeyDown={e=>{if(e.key==='ArrowRight')mover(1);if(e.key==='ArrowLeft')mover(-1)}}>
      {seleccion && <div className="aj-lightbox-inner">
        <button type="button" className="aj-close" onClick={cerrar} aria-label="Cerrar galería">×</button>
        <img src={imagenUrl(foto)} alt={`${seleccion.titulo}, foto ${toma+1}`}/>
        <div className="aj-lightbox-info">
          <span className="aj-kicker">{seleccion.grupo}</span><h3>{seleccion.titulo}</h3>
          {seleccion.fotos.length>1 && <>
            <div className="aj-gallery-nav"><button type="button" onClick={()=>mover(-1)} aria-label="Imagen anterior">←</button><span aria-live="polite">Foto {toma+1} de {seleccion.fotos.length}</span><button type="button" onClick={()=>mover(1)} aria-label="Imagen siguiente">→</button></div>
            <div className="aj-gallery-thumbs" aria-label="Fotos de esta creación">{seleccion.fotos.map((f,i)=><button key={f} type="button" aria-label={`Ver foto ${i+1}`} aria-pressed={toma===i} onClick={()=>setToma(i)}><img src={imagenUrl(f)} loading="lazy" alt=""/></button>)}</div>
          </>}
          <button className="aj-primary" type="button" onClick={()=>{cerrar();onCrear(seleccion.tipo||'personas',seleccion.estilo)}}>{seleccion.grupo==='Accesorios'?'Crear mi pedido con llavero':'Quiero crear mi mini'} ↗</button>
        </div>
      </div>}
    </dialog>
  </section>;
}
