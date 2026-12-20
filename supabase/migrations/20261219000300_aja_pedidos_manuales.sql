-- Fase 3. Crear pedidos de WhatsApp, Instagram y otros canales.
-- Se puede ejecutar después de la fase 1. Repetición segura de esta migración.
BEGIN;
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS origen text NOT NULL DEFAULT 'web';
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS notas_taller text NOT NULL DEFAULT '';
ALTER TABLE public.aja_pedidos DROP CONSTRAINT IF EXISTS aja_pedidos_origen_check;
ALTER TABLE public.aja_pedidos ADD CONSTRAINT aja_pedidos_origen_check CHECK(origen IN ('web','whatsapp','instagram','presencial','otro'));
ALTER TABLE public.aja_pagos DROP CONSTRAINT IF EXISTS aja_pagos_proveedor_check;
ALTER TABLE public.aja_pagos ADD CONSTRAINT aja_pagos_proveedor_check CHECK(proveedor IN ('bold_breb','mercado_pago','manual_externo'));
ALTER TABLE public.aja_pagos ADD COLUMN IF NOT EXISTS medio_manual text;
ALTER TABLE public.aja_pagos DROP CONSTRAINT IF EXISTS aja_pagos_manual_check;
ALTER TABLE public.aja_pagos ADD CONSTRAINT aja_pagos_manual_check CHECK(
  (proveedor <> 'manual_externo' AND medio_manual IS NULL)
  OR (proveedor='manual_externo' AND medio_manual IS NOT NULL AND medio_manual IN ('breb','transferencia','efectivo','otro') AND
      (estado<>'aprobado' OR verificado_por IS NOT NULL)));

-- Registro contable de dinero recibido fuera de la pasarela. No inicia cobros ni da por verificado un comprobante.
CREATE OR REPLACE FUNCTION public.aja_admin_registrar_abono(p_pedido uuid,p_monto bigint,p_medio text,p_referencia text,p_verificado boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos%ROWTYPE; v_pagado bigint; v_id uuid; v_existente public.aja_pagos%ROWTYPE; v_ref text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 v_ref:=btrim(p_referencia);
 IF p_verificado IS DISTINCT FROM true OR p_monto IS NULL OR p_monto<=0 OR p_medio IS NULL OR p_medio NOT IN ('breb','transferencia','efectivo','otro') OR v_ref IS NULL OR length(v_ref)<3 OR length(v_ref)>150
 THEN RAISE EXCEPTION 'Confirma el dinero recibido, su método y referencia única'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND OR o.total_cop IS NULL OR o.estado='cancelada' THEN RAISE EXCEPTION 'Pedido no válido para registro de pagos'; END IF;
 -- El mismo envío repetido no genera otro pago.
 SELECT * INTO v_existente FROM public.aja_pagos WHERE proveedor='manual_externo' AND referencia_proveedor=p_medio||':'||v_ref;
 IF FOUND THEN
  IF v_existente.pedido_id=p_pedido AND v_existente.monto_cop=p_monto AND v_existente.estado='aprobado' THEN RETURN v_existente.id; END IF;
  RAISE EXCEPTION 'Esa referencia ya se registró';
 END IF;
 IF EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=p_pedido AND estado IN ('creado','pendiente')) THEN
  RAISE EXCEPTION 'Primero concilia el intento de cobro pendiente';
 END IF;
 SELECT pagado_cop INTO v_pagado FROM public.aja_saldos WHERE pedido_id=p_pedido;
 IF p_monto>o.total_cop-COALESCE(v_pagado,0) THEN RAISE EXCEPTION 'El monto supera el saldo del pedido'; END IF;
 INSERT INTO public.aja_pagos(pedido_id,finalidad,proveedor,medio_manual,referencia_proveedor,monto_cop,estado,monto_confirmado_cop,verificado_en,verificado_por)
 VALUES(p_pedido,CASE WHEN COALESCE(v_pagado,0)=0 AND p_monto=o.total_cop THEN 'completo' WHEN COALESCE(v_pagado,0)<(o.total_cop+1)/2 THEN 'anticipo' ELSE 'saldo' END,'manual_externo',p_medio,p_medio||':'||v_ref,p_monto,'aprobado',p_monto,now(),auth.uid()) RETURNING id INTO v_id;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(p_pedido,'abono_manual_verificado',jsonb_build_object('pago_id',v_id,'monto_cop',p_monto,'medio',p_medio),auth.uid());
 -- Una creación ya embalada y sin deuda no debe quedarse en "Esperando pago".
 IF o.estado='esperando_pago' AND COALESCE(v_pagado,0)+p_monto>=o.total_cop THEN
  UPDATE public.aja_pedidos SET estado='embalaje',saldo_habilitado=false,actualizado_en=now() WHERE id=p_pedido;
  INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(p_pedido,'saldo_confirmado_listo_envio',jsonb_build_object('desde','esperando_pago','hacia','embalaje'),auth.uid());
 END IF;

 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p_pedido) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pago',v_id) ON CONFLICT(entidad,entidad_id) DO NOTHING;
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.aja_admin_registrar_abono(uuid,bigint,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_registrar_abono(uuid,bigint,text,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.aja_admin_crear_pedido(p_solicitud uuid,p_datos jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid; v_cliente uuid; v_item jsonb; v_producto uuid; v_pos int:=0; v_n int; v_a int; v_precio bigint; v_pa bigint; v_subtotal bigint:=0; v_desc bigint; v_envio bigint; v_total bigint; v_zona smallint; v_plan text; v_nombre text; v_email text; v_cel text; v_origen text; v_pago jsonb; v_medida numeric; v_linea text; v_llavero boolean; v_municipio varchar(5);
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_solicitud IS NULL OR p_datos IS NULL OR jsonb_typeof(p_datos)<>'object' OR octet_length(p_datos::text)>60000 THEN RAISE EXCEPTION 'Datos inválidos'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_solicitud::text,0));
 SELECT id INTO v_id FROM public.aja_pedidos WHERE clave_solicitud=p_solicitud;
 IF FOUND THEN RETURN v_id; END IF;
 v_nombre:=btrim(p_datos->>'nombre'); v_email:=nullif(lower(btrim(p_datos->>'email')),''); v_cel:=nullif(btrim(p_datos->>'celular'),'');
 v_origen:=p_datos->>'origen'; v_plan:=p_datos->>'plan_pago';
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
 INSERT INTO public.aja_pedidos(clave_solicitud,cliente_id,origen,plan_pago,subtotal_cop,descuento_cop,costo_envio_cop,total_cop,cliente_snapshot,direccion_entrega,zona_envio,codigo_municipio,area_entrega,fecha_deseada,notas_taller,precio_snapshot)
 VALUES(p_solicitud,v_cliente,v_origen,v_plan,v_subtotal,v_desc,v_envio,v_total,jsonb_build_object('nombre',v_nombre,'email',v_email,'celular',v_cel),jsonb_build_object('direccion',COALESCE(p_datos->>'direccion',''),'municipio',COALESCE(p_datos->>'ciudad','')),v_zona,v_municipio,CASE WHEN v_zona=4 THEN 'rural' WHEN v_zona IS NOT NULL THEN 'urbana' END,nullif(p_datos->>'fecha','')::date,COALESCE(p_datos->>'notas',''),jsonb_build_object('manual',true,'productos',p_datos->'productos')) RETURNING id INTO v_id;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'productos') LOOP
   v_pos:=v_pos+1;v_llavero:=COALESCE((v_item->>'figura_llavero')::boolean,false);
   INSERT INTO public.aja_productos(pedido_id,posicion,linea,estilo,medida_cm,cantidad,precio_figura_cop,base,sellado,figura_llavero,descripcion)
   VALUES(v_id,v_pos,v_item->>'linea',btrim(v_item->>'estilo'),nullif(v_item->>'medida_cm','')::numeric,(v_item->>'cantidad')::int,(v_item->>'precio')::bigint,CASE WHEN v_llavero THEN false ELSE COALESCE((v_item->>'base')::boolean,false) END,CASE WHEN v_llavero THEN 'Resina UV' ELSE nullif(v_item->>'sellado','') END,v_llavero,COALESCE(v_item->>'descripcion','')) RETURNING id INTO v_producto;
   IF COALESCE((v_item->>'accesorios')::int,0)>0 THEN
     INSERT INTO public.aja_accesorios(producto_id,nombre,cantidad,precio_unitario_cop) VALUES(v_producto,'Llavero personalizado',(v_item->>'accesorios')::int,COALESCE((v_item->>'precio_accesorio')::bigint,0));
   END IF;
 END LOOP;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(v_id,'pedido_manual',jsonb_build_object('origen',v_origen,'total_cop',v_total),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',v_id) ON CONFLICT(entidad,entidad_id) DO NOTHING;
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('cliente',v_cliente) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 v_pago:=p_datos->'pago';
 IF v_pago IS NOT NULL AND v_pago<>'null'::jsonb THEN
   PERFORM public.aja_admin_registrar_abono(v_id,(v_pago->>'monto')::bigint,v_pago->>'medio',v_pago->>'referencia',(v_pago->>'verificado')::boolean);
 END IF;
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.aja_admin_crear_pedido(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_crear_pedido(uuid,jsonb) TO authenticated;
COMMIT;
SELECT count(*) AS funciones_pedidos_manuales FROM pg_proc JOIN pg_namespace n ON pg_proc.pronamespace=n.oid WHERE n.nspname='public' AND proname IN ('aja_admin_crear_pedido','aja_admin_registrar_abono');
