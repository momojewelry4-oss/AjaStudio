import {normalizar,preguntas,compartidas} from './src/ficha.mjs';
import {hojas} from './src/impresion.mjs';
import assert from 'node:assert/strict';
function sample(kinds,grupo=''){
 const miembros=[...kinds].map(k=>{
  const m={tipo:k.toLowerCase()==='p'?'persona':'peludito',memoria:k!==k.toLowerCase()};
  for(const [key,,len,ex] of preguntas(m)){assert.ok(ex.length<=len,ex);m[key]=ex}
  return m;
 });
 const d={miembros,grupo,homenaje:miembros.some(m=>m.memoria)};
 for(const [key,,,ex] of compartidas(d))d[key]=ex;
 assert.deepEqual(normalizar(d),d);
 return d;
}
const f=sample('ppA','Familia');
const cases=[['a'],['p'],['pp','Pareja'],['ppp','Familia'],['pp','Amistades'],['pa'],['ppa','Familia'],['aa'],['P'],['A'],['ppA','Familia'],['ppp','Grupo'],['Ppa','Familia'],['aA'],['pppppppppppp','Familia']];
for(let i=0;i<cases.length;i++){
 const d=sample(...cases[i]);
 for(const m of d.miembros){
  for(const [key] of preguntas(m)){let v=m[key];m[key]=' ';assert.equal(normalizar(d),null);m[key]=v}
 }
 for(const [key] of compartidas(d)){let v=d[key];d[key]=' ';assert.equal(normalizar(d),null);d[key]=v}
 let out=hojas(d).join('');
 assert.equal((out.match(/>EN MEMORIA<|>IDENTIFICACIÓN MINI</g)||[]).length,d.miembros.length);
 assert.ok(!out.includes('Vigilante de ventanas'));
 assert.ok(!out.includes('Gómez Ríos'));
 assert.ok(!out.includes('Sonrisa de medio lado'));
}
assert.equal(normalizar({miembros:[{nombre:'Mila',tipo:'peludito',memoria:false,rasgo:'Oreja'}],grupo:'',homenaje:false}),null);
assert.equal(normalizar({...f,homenaje:false}),null);
assert.deepEqual(normalizar({omitir:true,miembros:[{}]}),{omitir:true});
assert.equal(hojas({omitir:true}).length,1);
console.log('Papelería OK');
import {mesa} from './src/mesa.mjs';
import {imprimir} from './src/impresion.mjs';
for(const ficha of [f,{omitir:true},null]){
 const nodes={};
 let output='';
 const shadow={
 set innerHTML(x){output=x},
 querySelector(s){return nodes[s]??={}},
 querySelectorAll(){return []}};
 const host={shadowRoot:shadow};
 mesa(host,async()=>({registro:ficha?{ficha}:null,editable:true}),null,'AJ-1024');
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(output.includes('wa.me/573202651103'),!!ficha);
 assert.equal(output.includes('AJ-1024'),!!ficha);
 assert.ok(!output.includes('imprimir')&&!output.includes('<svg')&&!output.includes('Gómez'));
}
assert.ok(typeof imprimir==='function');
console.log('Cliente, omisión y WhatsApp OK');

import {readFileSync} from 'node:fs';
const checkout=readFileSync(new URL('./src/SolicitudWebCheckout.jsx',import.meta.url),'utf8');
assert.ok(!checkout.includes('Enviar para confirmar')&&!checkout.includes('¡Solicitud recibida!'));
assert.ok(checkout.includes("data?.estado==='registrada'")&&checkout.includes("solicitudWeb('estado')"));
console.log('Textos y ruta de pago OK');
