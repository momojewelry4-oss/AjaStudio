export const TIPOS_DOCUMENTO=[
 ['CC','Cédula de ciudadanía'],['TI','Tarjeta de identidad'],['CE','Cédula de extranjería'],['PA','Pasaporte'],['PPT','Permiso por Protección Temporal'],['NIT','NIT'],['RC','Registro civil'],['OTRO','Otro documento']
];
export const documentoVacio={tipo:'',numero:'',nombre:''};
export function documentoValido(d){
 return !!d&&TIPOS_DOCUMENTO.some(([k])=>k===d.tipo)&&/^[A-Za-z0-9-]{3,25}$/.test(d.numero.trim())&&d.nombre.trim().length>=2&&d.nombre.trim().length<=180;
}
export function normalizarDocumento(d){return {tipo:d.tipo,numero:d.numero.trim(),nombre:d.nombre.trim()}}
export default function DocumentoEnvio({value,onChange,required=false,nombreSugerido='',disabled=false}){
 const set=(k,v)=>onChange({...value,[k]:v});
 return <>
 <label><span>Nombre de quien recibe {required?'*':'(opcional)'}</span><input type="text" value={value.nombre} maxLength={180} minLength={2} placeholder={nombreSugerido||'Nombre y apellido'} required={required} disabled={disabled} onChange={e=>set('nombre',e.target.value)}/></label>
 <label><span>Tipo de documento {required?'*':'(opcional)'}</span><select value={value.tipo} required={required} disabled={disabled} onChange={e=>set('tipo',e.target.value)}><option value="">Selecciona el documento</option>{TIPOS_DOCUMENTO.map(([k,l])=><option value={k} key={k}>{l}</option>)}</select></label>
 <label><span>Número de documento {required?'*':'(opcional)'}</span><input type="text" value={value.numero} minLength={3} maxLength={25} pattern="[A-Za-z0-9\\-]{3,25}" autoComplete="off" required={required} disabled={disabled} onChange={e=>set('numero',e.target.value)} placeholder="Sin puntos ni espacios"/></label>
 </>
}
