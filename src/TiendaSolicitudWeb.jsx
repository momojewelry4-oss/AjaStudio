import {useEffect,useState} from 'react';
import Cotizador from './Cotizador.jsx';
import {solicitudWeb} from './solicitudWebApi.js';
import {SolicitudRecibida,ContinuarFotos} from './SolicitudWebCheckout.jsx';
export default function TiendaSolicitudWeb(){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;solicitudWeb('estado').then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
 return <main className="aj-site"><div className="aj-demo">Invitación privada · Sin cobro automático</div><header className="aj-header"><div className="aj-logo">ajá<span>STUDIO</span></div><strong>Tu encargo personalizado</strong></header>
 {error?<section className="cotizador-section"><p role="alert">{error}</p></section>:!data?<section className="cotizador-section"><p role="status">Validando invitación…</p></section>:data.estado==='invitada'?<Cotizador tipoInicial="personas" subcategoriaInicial="Individual"/>:<section className="cotizador-section">{data.estado==='cargando'?<ContinuarFotos estado={data} onDone={setData}/>:<SolicitudRecibida data={data}/>}</section>}</main>;
}
