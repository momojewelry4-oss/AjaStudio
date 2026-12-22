import {useEffect,useRef} from 'react';
import {seguimiento} from './cliente/api';
import {mesa} from './mesa.mjs';
export default function Papeleria({pedido,token,jwt,imprimir,referencia}){
 const host=useRef(null),auth=useRef(jwt);
 auth.current=jwt;
 useEffect(()=>mesa(host.current,async datos=>pedido
 ?seguimiento('papeleria_taller',{...datos,pedido_id:pedido},await auth.current())
 :seguimiento('papeleria',{...datos,token}),imprimir,referencia),[pedido,token,imprimir,referencia]);
 return <div ref={host}/>;
}
