export const BASE=[3,5,7,10];
export function cantidad(p){
 if(p.estilo==='Peludito adicional')return 0;
 if((p.tipo||p.linea)==='personalizada')return 1;
 return Number(p.cantidad);
}
export function oferta(items,tasas,manual=0){
 const piezas=items.reduce((s,p)=>s+cantidad(p),0);
 const base=items.reduce((s,p)=>s+(cantidad(p)?Number(p.precioFigura??(Number(p.precio||0)*Number(p.cantidad))):0),0);
 const porcentaje=piezas<2?0:tasas[Math.min(piezas,5)-2];
 const automatico=Math.round(base*porcentaje/100), usa=automatico>manual;
 const siguiente=[2,3,4,5].find(i=>i>piezas&&tasas[i-2]>porcentaje);
 return {piezas,porcentaje,automatico,usa,descuento:Math.max(automatico,manual),siguiente:siguiente?{faltan:siguiente-piezas,tasa:tasas[siguiente-2]}:null};
}
