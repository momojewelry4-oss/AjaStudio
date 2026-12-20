-- AJÁ STUDIO | Fase 6: responsable, descuento y cancelación segura.
-- Ejecutar sobre las fases 1 a 5. Repetir no borra ni reemplaza datos.
BEGIN;
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS responsable text;
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS motivo_cancelacion text;
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS cancelado_en timestamptz;
ALTER TABLE public.aja_pedidos DROP CONSTRAINT IF EXISTS aja_pedidos_responsable_check;
ALTER TABLE public.aja_pedidos ADD CONSTRAINT aja_pedidos_responsable_check
 CHECK(responsable IS NULL OR responsable IN ('sergio','alejandra'));
CREATE INDEX IF NOT EXISTS aja_pedidos_responsable_idx ON public.aja_pedidos(responsable,estado,creado_en);

-- El total histórico se conserva en pedidos cancelados, pero no hay saldo exigible.
CREATE OR REPLACE VIEW public.aja_saldos WITH (security_invoker=true) AS
SELECT p.id AS pedido_id, p.referencia, p.total_cop,
 COALESCE(sum(CASE WHEN q.estado='aprobado' THEN q.monto_confirmado_cop-q.monto_reembolsado_cop ELSE 0 END),0)::bigint AS pagado_cop,
 CASE WHEN p.estado='cancelada' THEN 0::bigint WHEN p.total_cop IS NULL THEN NULL ELSE
 GREATEST(0,p.total_cop-COALESCE(sum(CASE WHEN q.estado='aprobado' THEN q.monto_confirmado_cop-q.monto_reembolsado_cop ELSE 0 END),0))::bigint END AS saldo_cop
FROM public.aja_pedidos p LEFT JOIN public.aja_pagos q ON q.pedido_id=p.id
GROUP BY p.id,p.referencia,p.total_cop;
REVOKE ALL ON TABLE public.aja_saldos FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE public.aja_saldos TO authenticated,service_role;
INSERT INTO public.aja_sync_sheets(entidad,entidad_id) SELECT 'pedido',id FROM public.aja_pedidos WHERE estado='cancelada'
ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp();

CREATE OR REPLACE FUNCTION public.aja_admin_asignar(p_pedido uuid,p_responsable text,p_version timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $asignar$
DECLARE o public.aja_pedidos%ROWTYPE;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_responsable IS NOT NULL AND p_responsable NOT IN ('sergio','alejandra') THEN RAISE EXCEPTION 'Responsable inválido'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
 IF o.actualizado_en IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'El pedido cambió. Actualiza el taller e inténtalo de nuevo.'; END IF;
 IF o.estado='cancelada' THEN RAISE EXCEPTION 'El pedido está cancelado'; END IF;
 IF o.responsable IS NOT DISTINCT FROM p_responsable THEN RETURN; END IF;
 UPDATE public.aja_pedidos SET responsable=p_responsable,actualizado_en=clock_timestamp() WHERE id=p_pedido;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id)
 VALUES(p_pedido,'responsable_cambiado',jsonb_build_object('anterior',o.responsable,'responsable',p_responsable),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p_pedido)
 ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp();
END;
$asignar$;
REVOKE ALL ON FUNCTION public.aja_admin_asignar(uuid,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_asignar(uuid,text,timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.aja_admin_descontar(p_pedido uuid,p_tipo text,p_valor numeric,p_motivo text,p_version timestamptz)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $descuento$
DECLARE o public.aja_pedidos%ROWTYPE; d bigint; nuevo bigint; pagado bigint; motivo text; etapa text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 motivo:=btrim(p_motivo);
 IF motivo IS NULL OR length(motivo) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'Escribe un motivo del descuento (3 a 300 caracteres)'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
 IF o.actualizado_en IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'El pedido cambió. Actualiza el taller e inténtalo de nuevo.'; END IF;
 IF o.por_cotizar OR o.total_cop IS NULL OR o.estado IN ('cancelada','enviada','entregada') THEN RAISE EXCEPTION 'No se puede modificar el descuento de este pedido'; END IF;
 IF p_valor IS NULL OR p_valor::text IN ('NaN','Infinity','-Infinity') OR p_valor<0 THEN RAISE EXCEPTION 'Descuento inválido'; END IF;
 IF p_tipo='porcentaje' AND p_valor<=100 AND p_valor=round(p_valor,2) THEN
   d:=round(o.subtotal_cop::numeric*p_valor/100)::bigint;
 ELSIF p_tipo='cop' AND p_valor<=o.subtotal_cop AND p_valor=trunc(p_valor) THEN
   d:=p_valor::bigint;
 ELSE RAISE EXCEPTION 'Revisa el descuento: pesos enteros o porcentaje entre 0 y 100 con hasta 2 decimales';
 END IF;
 IF d=o.descuento_cop THEN RETURN o.total_cop; END IF;
 IF EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=p_pedido AND estado IN ('creado','pendiente','en_disputa')) THEN RAISE EXCEPTION 'Primero concilia el cobro pendiente o en disputa'; END IF;
 SELECT COALESCE(sum(monto_confirmado_cop-monto_reembolsado_cop),0)::bigint INTO pagado FROM public.aja_pagos WHERE pedido_id=p_pedido;
 nuevo:=o.subtotal_cop-d+o.costo_envio_cop;
 IF nuevo<pagado THEN RAISE EXCEPTION 'El nuevo total es menor que el dinero recibido. Primero concilia la devolución correspondiente.'; END IF;
 IF o.estado<>'por_confirmar' AND nuevo>o.total_cop AND pagado<(CASE WHEN o.plan_pago='completo' THEN nuevo ELSE (nuevo+1)/2 END) THEN
  RAISE EXCEPTION 'El cambio dejaría incompleto el pago inicial de un pedido en producción.';
 END IF;
 etapa:=CASE WHEN o.estado='esperando_pago' AND pagado>=nuevo THEN 'embalaje' ELSE o.estado END;
 UPDATE public.aja_pedidos SET descuento_cop=d,total_cop=nuevo,estado=etapa,
 saldo_habilitado=CASE WHEN etapa IN ('embalaje','esperando_pago') THEN pagado<nuevo ELSE false END,
 actualizado_en=clock_timestamp() WHERE id=p_pedido;
 -- Impide utilizar un enlace de simulación cuyo importe quedó desactualizado.
 UPDATE public.aja_mp_sesiones_prueba SET expira_en=clock_timestamp() WHERE pedido_id=p_pedido AND expira_en>clock_timestamp();
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id)
 VALUES(p_pedido,'descuento_actualizado',jsonb_build_object('anterior_cop',o.descuento_cop,'descuento_cop',d,'total_anterior_cop',o.total_cop,'total_cop',nuevo,'motivo',motivo,'estado_anterior',o.estado,'estado',etapa),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p_pedido)
 ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp();
 RETURN nuevo;
END;
$descuento$;
REVOKE ALL ON FUNCTION public.aja_admin_descontar(uuid,text,numeric,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_descontar(uuid,text,numeric,text,timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.aja_admin_cancelar(p_pedido uuid,p_motivo text,p_version timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $cancelar$
DECLARE o public.aja_pedidos%ROWTYPE; motivo text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 motivo:=btrim(p_motivo);
 IF motivo IS NULL OR length(motivo) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'Escribe un motivo de cancelación (3 a 300 caracteres)'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
 IF o.estado='cancelada' THEN RETURN; END IF;
 IF o.actualizado_en IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'El pedido cambió. Actualiza el taller e inténtalo de nuevo.'; END IF;
 IF o.estado IN ('enviada','entregada') THEN RAISE EXCEPTION 'No se cancela un pedido enviado o entregado desde este panel'; END IF;
 IF EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=p_pedido AND (estado IN ('creado','pendiente','en_disputa') OR monto_confirmado_cop>monto_reembolsado_cop)) THEN
  RAISE EXCEPTION 'Hay dinero recibido o un cobro sin conciliar. No se cancela hasta resolverlo.';
 END IF;
 UPDATE public.aja_pedidos SET estado='cancelada',motivo_cancelacion=motivo,cancelado_en=clock_timestamp(),saldo_habilitado=false,actualizado_en=clock_timestamp() WHERE id=p_pedido;
 UPDATE public.aja_accesos_pedido SET revocado_en=clock_timestamp() WHERE pedido_id=p_pedido AND revocado_en IS NULL;
 UPDATE public.aja_mp_sesiones_prueba SET expira_en=clock_timestamp() WHERE pedido_id=p_pedido AND expira_en>clock_timestamp();
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id)
 VALUES(p_pedido,'pedido_cancelado',jsonb_build_object('estado_anterior',o.estado,'motivo',motivo,'total_historico_cop',o.total_cop),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p_pedido)
 ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp();
END;
$cancelar$;
REVOKE ALL ON FUNCTION public.aja_admin_cancelar(uuid,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_cancelar(uuid,text,timestamptz) TO authenticated;

-- La asignación en un pedido nuevo se guarda en la misma transacción.
CREATE OR REPLACE FUNCTION public.aja_admin_crear_pedido(p_solicitud uuid,p_datos jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $crear$
DECLARE v_id uuid; v_cliente uuid; v_item jsonb; v_producto uuid; v_pos int:=0; v_n int; v_a int; v_precio bigint; v_pa bigint; v_subtotal bigint:=0; v_desc bigint; v_envio bigint; v_total bigint; v_zona smallint; v_plan text; v_nombre text; v_email text; v_cel text; v_origen text; v_pago jsonb; v_medida numeric; v_linea text; v_llavero boolean; v_municipio varchar(5); v_responsable text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_solicitud IS NULL OR p_datos IS NULL OR jsonb_typeof(p_datos)<>'object' OR octet_length(p_datos::text)>60000 THEN RAISE EXCEPTION 'Datos inválidos'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_solicitud::text,0));
 SELECT id INTO v_id FROM public.aja_pedidos WHERE clave_solicitud=p_solicitud;
 IF FOUND THEN RETURN v_id; END IF;
 v_nombre:=btrim(p_datos->>'nombre'); v_email:=nullif(lower(btrim(p_datos->>'email')),''); v_cel:=nullif(btrim(p_datos->>'celular'),'');
 v_origen:=p_datos->>'origen'; v_plan:=p_datos->>'plan_pago';
 v_responsable:=nullif(p_datos->>'responsable','');
 IF v_responsable IS NOT NULL AND v_responsable NOT IN ('sergio','alejandra') THEN RAISE EXCEPTION 'Responsable inválido'; END IF;
 IF v_nombre IS NULL OR length(v_nombre) NOT BETWEEN 1 AND 180 OR (v_email IS NULL AND v_cel IS NULL) OR length(COALESCE(v_email,''))>254 OR length(COALESCE(v_cel,''))>40 OR v_origen IS NULL OR v_origen NOT IN ('whatsapp','instagram','presencial','otro') OR v_plan IS NULL OR v_plan NOT IN ('anticipo','completo') THEN RAISE EXCEPTION 'Revisa los datos del cliente y del pedido'; END IF;
 IF jsonb_typeof(p_datos->'productos') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Faltan figuras'; END IF;
 IF jsonb_array_length(p_datos->'productos') NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Agrega entre 1 y 20 referencias'; END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'productos') LOOP
   v_n:=(v_item->>'cantidad')::int;v_a:=COALESCE((v_item->>'accesorios')::int,0);v_precio:=(v_item->>'precio')::bigint;v_pa:=COALESCE((v_item->>'precio_accesorio')::bigint,0);
   v_medida:=nullif(v_item->>'medida_cm','')::numeric;v_linea:=v_item->>'linea';v_llavero:=COALESCE((v_item->>'figura_llavero')::boolean,false);
   IF v_n IS NULL OR v_n NOT BETWEEN 1 AND 100 OR v_a NOT BETWEEN 0 AND 100 OR v_precio IS NULL OR v_precio NOT BETWEEN 0 AND 100000000 OR v_pa NOT BETWEEN 0 AND 100000000 OR v_linea IS NULL OR v_linea NOT IN ('personas','mascotas','personalizada') OR nullif(btrim(v_item->>'estilo'),'') IS NULL OR length(v_item->>'estilo')>120 OR length(COALESCE(v_item->>'descripcion',''))>3000 OR (v_medida IS NOT NULL AND v_medida NOT BETWEEN 3 AND 30) OR (v_llavero AND (v_medida IS NULL OR v_medida>9)) THEN RAISE EXCEPTION 'Revisa las figuras, precios y medidas'; END IF;
   v_subtotal:=v_subtotal+v_n*v_precio+v_a*v_pa;
 END LOOP;
 v_desc:=COALESCE((p_datos->>'descuento')::bigint,0);v_envio:=(p_datos->>'envio')::bigint;v_zona:=nullif(p_datos->>'zona','')::smallint;v_municipio:=nullif(p_datos->>'municipio','');
 IF v_desc<0 OR v_desc>v_subtotal OR v_envio IS NULL OR v_envio NOT BETWEEN 0 AND 10000000 OR v_subtotal>1000000000 OR length(COALESCE(p_datos->>'notas',''))>3000 OR length(COALESCE(p_datos->>'direccion',''))>1000 THEN RAISE EXCEPTION 'Revisa descuento, envío o notas'; END IF;
 v_total:=v_subtotal-v_desc+v_envio;
 -- Reutilizar cliente solamente cuando la coincidencia de contacto sea inequívoca.
 IF v_email IS NOT NULL THEN
   SELECT id INTO v_cliente FROM public.aja_clientes WHERE lower(email)=v_email AND (v_cel IS NULL OR celular=v_cel OR celular IS NULL) ORDER BY creado_en LIMIT 1;
 ELSIF v_cel IS NOT NULL THEN
   SELECT id INTO v_cliente FROM public.aja_clientes WHERE celular=v_cel ORDER BY creado_en LIMIT 1;
 END IF;
 IF v_cliente IS NULL THEN INSERT INTO public.aja_clientes(nombre,email,celular) VALUES(v_nombre,v_email,v_cel) RETURNING id INTO v_cliente; END IF;
 INSERT INTO public.aja_pedidos(clave_solicitud,cliente_id,origen,plan_pago,subtotal_cop,descuento_cop,costo_envio_cop,total_cop,cliente_snapshot,direccion_entrega,zona_envio,codigo_municipio,area_entrega,fecha_deseada,notas_taller,precio_snapshot,responsable)
 VALUES(p_solicitud,v_cliente,v_origen,v_plan,v_subtotal,v_desc,v_envio,v_total,jsonb_build_object('nombre',v_nombre,'email',v_email,'celular',v_cel),jsonb_build_object('direccion',COALESCE(p_datos->>'direccion',''),'municipio',COALESCE(p_datos->>'ciudad','')),v_zona,v_municipio,CASE WHEN v_zona=4 THEN 'rural' WHEN v_zona IS NOT NULL THEN 'urbana' END,nullif(p_datos->>'fecha','')::date,COALESCE(p_datos->>'notas',''),jsonb_build_object('manual',true,'productos',p_datos->'productos'),v_responsable) RETURNING id INTO v_id;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'productos') LOOP
   v_pos:=v_pos+1;v_llavero:=COALESCE((v_item->>'figura_llavero')::boolean,false);
   INSERT INTO public.aja_productos(pedido_id,posicion,linea,estilo,medida_cm,cantidad,precio_figura_cop,base,sellado,figura_llavero,descripcion)
   VALUES(v_id,v_pos,v_item->>'linea',btrim(v_item->>'estilo'),nullif(v_item->>'medida_cm','')::numeric,(v_item->>'cantidad')::int,(v_item->>'precio')::bigint,CASE WHEN v_llavero THEN false ELSE COALESCE((v_item->>'base')::boolean,false) END,CASE WHEN v_llavero THEN 'Resina UV' ELSE nullif(v_item->>'sellado','') END,v_llavero,COALESCE(v_item->>'descripcion','')) RETURNING id INTO v_producto;
   IF COALESCE((v_item->>'accesorios')::int,0)>0 THEN
     INSERT INTO public.aja_accesorios(producto_id,nombre,cantidad,precio_unitario_cop) VALUES(v_producto,'Llavero personalizado',(v_item->>'accesorios')::int,COALESCE((v_item->>'precio_accesorio')::bigint,0));
   END IF;
 END LOOP;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(v_id,'pedido_manual',jsonb_build_object('origen',v_origen,'total_cop',v_total,'responsable',v_responsable),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',v_id) ON CONFLICT(entidad,entidad_id) DO NOTHING;
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('cliente',v_cliente) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 v_pago:=p_datos->'pago';
 IF v_pago IS NOT NULL AND v_pago<>'null'::jsonb THEN
   PERFORM public.aja_admin_registrar_abono(v_id,(v_pago->>'monto')::bigint,v_pago->>'medio',v_pago->>'referencia',(v_pago->>'verificado')::boolean);
 END IF;
 RETURN v_id;
END;
$crear$;
REVOKE ALL ON FUNCTION public.aja_admin_crear_pedido(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_crear_pedido(uuid,jsonb) TO authenticated;

COMMIT;
SELECT 'Taller actualizado: responsables, descuentos y cancelación segura' AS resultado;
