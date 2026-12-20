// Datos ficticios; solo se cargan en la compilación de vista previa.
const fecha=new Date().toISOString();
const clients=['Valentina (ejemplo)','Camila (ejemplo)','Sofía (ejemplo)','Dani (ejemplo)'].map((nombre,i)=>({id:'d'+i,nombre,email:'demo@example.test',celular:'',creado_en:fecha}));
const pedidos=[
 ['MIGA-7K4P','pintando',150000,75000,'Parejitas','galeria/parejita-azul-01.webp'],
 ['NUBE-3R8M','por_imprimir',75000,37500,'Individual','galeria/figura-negra-01.webp'],
 ['CANELA-6T4H','embalaje',63000,63000,'Realistas','galeria/perrito-orejas-01.webp'],
 ['MOKA-2P7R','esperando_pago',95000,47500,'Cabezoncitos','galeria/perrito-cabezon-01.webp']
].map(([referencia,estado,total_cop,pagado,estilo,foto],i)=>({id:'p'+i,referencia,estado,total_cop,pagado,estilo,foto,cliente_id:'d'+i,plan_pago:'anticipo',por_cotizar:false,creado_en:fecha,origen:i===0?'whatsapp':i===1?'instagram':'web',saldo_habilitado:['embalaje','esperando_pago'].includes(estado)&&pagado<total_cop,costo_envio_cop:i===2?12000:0,subtotal_cop:total_cop-(i===2?12000:0),descuento_cop:0,responsable:i===0?'alejandra':i===1?'sergio':i===2?'alejandra':null,actualizado_en:fecha,fecha_deseada:'2027-01-15'}));
export const ejemplo={
 clientes:clients,pedidos,
 saldos:pedidos.map(p=>({pedido_id:p.id,referencia:p.referencia,total_cop:p.total_cop,pagado_cop:p.pagado,saldo_cop:p.total_cop-p.pagado})),
 productos:pedidos.map(p=>({id:p.id+'-1',pedido_id:p.id,estilo:p.estilo,linea:'personas',cantidad:1,precio_figura_cop:p.total_cop-p.costo_envio_cop,base:true,sellado:'Laca mate',descripcion:'Referencia de demostración'})),
 accesorios:[],media:[],
 pagos:pedidos.filter(p=>p.pagado>0).map(p=>({id:p.id+'-p',pedido_id:p.id,finalidad:'anticipo',proveedor:'mercado_pago',monto_cop:p.pagado,monto_confirmado_cop:p.pagado,monto_reembolsado_cop:0,estado:'aprobado',creado_en:fecha})),
 bloqueos:[],
 tarifas:[{vigente_desde:'2027-01-01T05:00:00Z',valores:{individualPorCm:11000,pareja7_5cm:143000,accesorio:10000,conversionFiguraLlavero:0}},{vigente_desde:'2026-01-01T05:00:00Z',valores:{individualPorCm:10000,pareja7_5cm:130000,accesorio:7000,conversionFiguraLlavero:0}}],
 zonas:[{zona:1,nombre:'Bogotá y alrededores',tarifa_cop:0,minimo_gratis_cop:0},{zona:2,nombre:'Nacional',tarifa_cop:12000,minimo_gratis_cop:150000},{zona:3,nombre:'Difícil acceso',tarifa_cop:20000,minimo_gratis_cop:250001},{zona:4,nombre:'Vereda',tarifa_cop:70000,minimo_gratis_cop:null}]
};
