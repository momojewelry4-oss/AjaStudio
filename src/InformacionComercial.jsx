import {useEffect,useState} from 'react';
import {solicitudPublica} from './solicitudWebApi';
export default function InformacionComercial({info,consultar=false}){
 const [remota,setRemota]=useState(null);
 useEffect(()=>{if(!consultar)return;let vigente=true;solicitudPublica('publica_config').then(d=>{if(vigente)setRemota(d.info_comercial)}).catch(()=>{});return()=>{vigente=false}},[consultar]);
 const i=info||remota;if(!i)return null;
 return <details style={{margin:'14px 0',fontSize:13,lineHeight:1.5,textAlign:'left'}}><summary style={{cursor:'pointer',fontWeight:700}}>Información del comercio, condiciones y privacidad</summary><div style={{padding:'10px 0',overflowWrap:'anywhere'}}>
 <strong>{i.responsable}</strong><p>Identificación comercial: {i.nit}<br/>Dirección de atención: {i.direccion}<br/>Correo: <a href={'mailto:'+i.correo}>{i.correo}</a></p>
 <h4>Condiciones de compra</h4><p style={{whiteSpace:'pre-wrap'}}>{i.condiciones}</p><h4>Tratamiento de datos personales</h4><p style={{whiteSpace:'pre-wrap'}}>{i.privacidad}</p></div></details>
}
