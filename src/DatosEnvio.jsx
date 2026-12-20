// Mantiene la compatibilidad con los pedidos antiguos y con la SQL instalada.
// Los datos adicionales de entrega se almacenan dentro del campo dirección,
// y el documento de identidad permanece separado, en documento_envio.
const campos = [
 ['complemento','Complemento de dirección'],
 ['indicaciones','Indicaciones de entrega'],
 ['celularDestinatario','Celular del destinatario'],
 ['barrio','Barrio o vereda']
];
export const extrasEnvioVacios={complemento:'',indicaciones:'',celularDestinatario:'',barrio:''};

export function unirDireccion(direccion,extras={}){
 return [String(direccion||'').trim(),...campos.flatMap(([k,label])=>{
  const valor=String(extras[k]||'').trim().replace(/[\r\n]+/g,' ');
  return valor?[`${label}: ${valor}`]:[];
 })].filter(Boolean).join('\n');
}
export function separarDireccion(direccion){
 const valores={direccion:'',...extrasEnvioVacios},base=[];
 for(const linea of String(direccion||'').split(/\r?\n/)){
  const campo=campos.find(([,label])=>linea.startsWith(label+': '));
  if(campo){
   const [k,label]=campo;
   valores[k]=[valores[k],linea.slice(label.length+2)].filter(Boolean).join(' · ');
  }else base.push(linea);
 }
 valores.direccion=base.join('\n').trim();
 return valores;
}
export function camposEntrega(pedido,cliente={}){
 const d=pedido.direccion_entrega||{},c=pedido.cliente_snapshot||{};
 const parsed=separarDireccion(d.direccion);
 let municipio=d.municipio||'',departamento=d.departamento||'';
 if(!departamento&&municipio.includes(', ')){
  const partes=municipio.split(', ');departamento=partes.pop();municipio=partes.join(', ');
 }
 return {...parsed,
  municipio,departamento,
  barrio:d.barrio||parsed.barrio,
  complemento:d.complemento||parsed.complemento,
  indicaciones:d.indicaciones||parsed.indicaciones,
  celularDestinatario:d.celular_destinatario||parsed.celularDestinatario,
  celular:c.celular||cliente?.celular||'',
  cliente:c.nombre||cliente?.nombre||'',
  correo:c.email||cliente?.email||''
 };
}
export function CamposDireccionAdicionales({value,onChange,incluirBarrio=false}){
 const set=(k,v)=>onChange({...value,[k]:v});
 return <>
 {incluirBarrio&&<label><span>Barrio o vereda (opcional)</span><input maxLength={150} value={value.barrio} onChange={e=>set('barrio',e.target.value)}/></label>}
 <label><span>Apartamento, torre o interior (opcional)</span><input maxLength={120} value={value.complemento} onChange={e=>set('complemento',e.target.value)} placeholder="Ej. Torre 2, apto. 401"/></label>
 <label><span>Indicaciones adicionales (opcional)</span><input maxLength={150} value={value.indicaciones} onChange={e=>set('indicaciones',e.target.value)} placeholder="Ej. Dejar en portería"/></label>
 <label><span>Celular del destinatario, si es diferente (opcional)</span><input type="tel" maxLength={25} value={value.celularDestinatario} onChange={e=>set('celularDestinatario',e.target.value)} placeholder="Número de quien recibe"/></label>
 </>
}
