import {useEffect,useState} from 'react';
import Cotizador from './Cotizador';
import {checkoutPrueba} from './checkoutPrueba.js';
import {PedidoWebCreado} from './CheckoutPrueba.jsx';
export default function TiendaPrueba(){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;checkoutPrueba('checkout_estado').then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
 return <main className="aj-site"><div className="aj-demo">Ambiente privado de prueba · Sin pedidos ni dinero reales</div>
  <header className="aj-header"><div className="aj-logo">ajá<span>STUDIO</span></div><strong>Prueba del cotizador</strong></header>
  {error?<section className="cotizador-section"><p role="alert">{error}</p></section>:!data?<section className="cotizador-section"><p role="status">Comprobando invitación…</p></section>:data.creado?<section className="cotizador-section"><PedidoWebCreado data={data}/></section>:<Cotizador tipoInicial="personas" subcategoriaInicial="Individual"/>}
 </main>;
}
