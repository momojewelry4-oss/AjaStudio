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

import {preparar,titulo,mensaje} from './src/integrantes.mjs';
const par={linea:'personas',estilo:'Parejitas',cantidad:1};
assert.equal(preparar([par]).grupo,'Pareja');
assert.equal(preparar([{...par,estilo:'Parejita M',cantidad:2}]).miembros.length,4);
assert.equal(preparar([{linea:'personalizada',cantidad:2}]).miembros.length,2);
const trio=preparar([{...par,conMascota:true}]);
assert.deepEqual(trio.miembros.map(x=>x.tipo),['persona','persona','peludito']);
assert.equal(titulo(trio.miembros,2),'Peludito 1');
assert.equal(trio.grupo,'Familia');
assert.ok(mensaje(trio).includes('Si tuviera trabajo'));
trio.miembros[0].nombre='Confidencial';assert.ok(!mensaje(trio).includes('Confidencial'));
assert.equal(preparar([{linea:'mascotas',cantidad:2}]).miembros[1].tipo,'peludito');
console.log('Integrantes y preguntas OK');

import {resumen,ajustarMixto} from './src/integrantes.mjs';
for(const [lineas,tipos] of [
 [[{linea:'personas',estilo:'Individual',cantidad:1,conMascota:true}],'pa'],
 [[{...par,conMascota:true}],'ppa'],
 [[{linea:'personalizada',cantidad:2},{linea:'mascotas',cantidad:1}],'ppa'],
 [[{linea:'mascotas',cantidad:1},{linea:'personas',estilo:'Parejita S',cantidad:1}],'ppa'],
 [[{...par,conMascota:true,cantidad:2}],'ppppaa'],
 [[{linea:'personas',estilo:'Individual',cantidad:1},{linea:'mascotas',cantidad:2}],'paa']]){
 const draft=preparar(lineas);
 assert.equal(draft.miembros.map(m=>m.tipo==='persona'?'p':'a').join(''),tipos);
 const d=sample(tipos,draft.grupo),svg=hojas(d).join('');
 assert.equal((svg.match(/>Registro familiar</g)||[]).length,2);
 assert.equal((svg.match(/>IDENTIFICACIÓN MINI</g)||[]).length,tipos.length);
 assert.equal((svg.match(/>Oficio del peludito</g)||[]).length,tipos.split('a').length-1);
 assert.ok(mensaje(d).includes('Peludito 1'));
}
const manual=preparar([par]);manual.miembros[0].nombre='Paula';
assert.ok(ajustarMixto(manual,2));assert.equal(manual.miembros[0].nombre,'Paula');
assert.equal(resumen(manual.miembros),'2 personitas + 1 peludito');
console.log('Registros familiares mixtos, identificaciones y oficios OK');

import {BASE,oferta} from './src/volumen.mjs';
import {piezas,tarjetas,paginas} from './src/admin/documentos.mjs';
{
 const j={registro:{ficha:sample('ppa','Familia')},fotos:[{img:true}]};
 const rows=[{linea:'personas',estilo:'Parejita L',cantidad:1,precio:200000},{linea:'mascotas',estilo:'Peludito adicional',cantidad:1,precio:50000}];
 assert.equal(piezas(rows),1);
 assert.equal(piezas([{linea:'personalizada',cantidad:3}]),1);
 assert.equal(piezas([{linea:'personas',cantidad:3}]),3);
 assert.equal(tarjetas(j).filter(t=>t.tipo==='Identificación').length,3);
 assert.equal(tarjetas(j).filter(t=>t.grande).length,1);
 assert.equal(paginas(j,true).length,1);
 assert.deepEqual(paginas(j,false).flat().find(([t])=>t.foto).slice(3),[84.2,112.2]);
 for(const n of [1,2,3,4,5,8]){
 const v=oferta([{cantidad:n,precio:75000}],BASE);
 assert.equal(v.automatico,75000*n*([0,0,3,5,7,10][Math.min(5,n)])/100)
 }
 assert.equal(oferta([...rows,rows[0]],BASE).automatico,12000);
 assert.equal(oferta([...rows,rows[0]],BASE,20000).descuento,20000);
 const s={sorpresa:true,miembros:[{tipo:'persona',memoria:false,nombre:'Santi'}],grupo:'',homenaje:false,de:'Ana',para:'Vale',mensaje:'Te quiero',ocasion:'Navidad'};
 assert.deepEqual(normalizar(s),s);assert.equal(normalizar({...s,para:''}),null);
 console.log('Regalo, descuentos, piezas y papel OK')
}
