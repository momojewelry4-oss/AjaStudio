-- Operaciones deliberadas por pedido. Instalar no elimina ni archiva ningún registro.
BEGIN;

-- Borra sólo pruebas declaradas por la persona administradora.
-- Los abonos manuales ficticios son indistinguibles de los reales para la base;
-- la afirmación explícita es imprescindible. Nunca se borran operaciones de la pasarela.
CREATE OR REPLACE FUNCTION public.aja_admin_eliminar_prueba(p_pedido uuid,p_referencia text,p_confirmacion text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos; n integer;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND OR o.referencia IS DISTINCT FROM p_referencia OR p_confirmacion IS DISTINCT FROM 'PRUEBA SIN DINERO REAL' THEN
  RAISE EXCEPTION 'Confirma que es una prueba sin dinero real y selecciona el pedido correcto';
 END IF;
 IF EXISTS(SELECT 1 FROM public.aja_pagos p WHERE p.pedido_id=o.id AND p.proveedor<>'manual_externo')
 OR EXISTS(SELECT 1 FROM public.aja_portal_cobros c JOIN public.aja_pagos p ON p.id=c.pago_id WHERE p.pedido_id=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_pilotos WHERE pedido_id=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_activaciones WHERE pedido_piloto=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_config WHERE pedido_piloto=o.id) THEN
  RAISE EXCEPTION 'Tiene intentos de cobro de producción o evidencia de piloto. Retíralo del taller conservando la contabilidad.';
 END IF;
 -- Bloquear las sesiones de simulación mientras se descartan.
 PERFORM id FROM public.aja_mp_sesiones_prueba WHERE pedido_id=o.id FOR UPDATE;
 PERFORM id FROM public.aja_breb_sesiones_prueba WHERE pedido_id=o.id FOR UPDATE;
 -- No competir con la carga de un comprobante de prueba en ese instante.
 IF EXISTS(SELECT 1 FROM public.aja_breb_comprobantes_prueba i JOIN public.aja_breb_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id AND i.estado='cargando' AND i.creado_en>now()-interval '5 minutes')
 OR EXISTS(SELECT 1 FROM public.aja_mp_intentos_prueba i JOIN public.aja_mp_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id AND i.medio='breb' AND i.estado='creado' AND i.creado_en>now()-interval '5 minutes') THEN
  RAISE EXCEPTION 'Hay una posible carga de prueba en curso. Espera cinco minutos y vuelve a intentar.';
 END IF;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,m.cloudinary_public_id,m.cloudinary_delivery_type FROM public.aja_media m WHERE m.pedido_id=o.id
 AND NOT EXISTS(SELECT 1 FROM public.aja_media x WHERE x.pedido_id<>o.id AND x.cloudinary_public_id=m.cloudinary_public_id AND x.cloudinary_delivery_type=m.cloudinary_delivery_type)
 AND NOT EXISTS(SELECT 1 FROM public.aja_solicitudes_web_fotos f JOIN public.aja_solicitudes_web s ON s.id=f.solicitud_id WHERE f.cloudinary_public_id=m.cloudinary_public_id AND s.pedido_id IS DISTINCT FROM o.id)
 ON CONFLICT DO NOTHING;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,f.cloudinary_public_id,'authenticated' FROM public.aja_solicitudes_web_fotos f JOIN public.aja_solicitudes_web s ON s.id=f.solicitud_id WHERE s.pedido_id=o.id AND f.estado='lista'
 AND NOT EXISTS(SELECT 1 FROM public.aja_media x WHERE x.pedido_id<>o.id AND x.cloudinary_public_id=f.cloudinary_public_id AND x.cloudinary_delivery_type='authenticated')
 ON CONFLICT DO NOTHING;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,coalesce(i.cloudinary_public_id,'aja_pruebas_mixtas/'||i.id::text),'authenticated' FROM public.aja_mp_intentos_prueba i JOIN public.aja_mp_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id AND i.medio='breb' ON CONFLICT DO NOTHING;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,coalesce(i.cloudinary_public_id,'aja_pruebas_breb/'||i.id::text),'authenticated' FROM public.aja_breb_comprobantes_prueba i JOIN public.aja_breb_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id ON CONFLICT DO NOTHING;
 -- Marcas de borrado: el sincronizador existente recibe el ID sin datos y
 -- limpia los valores del renglón de prueba, incluidos los montos ficticios.
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id)
 SELECT 'pedido',o.id
 UNION ALL SELECT 'pago',p.id FROM public.aja_pagos p WHERE p.pedido_id=o.id
 UNION ALL SELECT 'historial',h.id FROM public.aja_historial h WHERE h.pedido_id=o.id
 ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp(),error_resumido=NULL;
 DELETE FROM public.aja_avisos_taller WHERE (tipo='pedido' AND entidad_id=o.id) OR (tipo='solicitud' AND entidad_id IN(SELECT id FROM public.aja_solicitudes_web WHERE pedido_id=o.id));
 DELETE FROM public.aja_solicitudes_web_fotos WHERE solicitud_id IN(SELECT id FROM public.aja_solicitudes_web WHERE pedido_id=o.id);
 DELETE FROM public.aja_solicitudes_web WHERE pedido_id=o.id;
 DELETE FROM public.aja_accesos_pedido WHERE pedido_id=o.id;
 DELETE FROM public.aja_media WHERE pedido_id=o.id;
 DELETE FROM public.aja_accesorios WHERE producto_id IN(SELECT id FROM public.aja_productos WHERE pedido_id=o.id);
 DELETE FROM public.aja_productos WHERE pedido_id=o.id;
 DELETE FROM public.aja_historial WHERE pedido_id=o.id;
 DELETE FROM public.aja_pagos WHERE pedido_id=o.id AND proveedor='manual_externo';
 DELETE FROM public.aja_pedidos WHERE id=o.id;
 -- Cascada: sesiones de prueba, códigos de seguimiento, avisos de Sergio.
 -- El cliente puede tener pedidos reales y se conserva.
 SELECT count(*) INTO n FROM public.aja_limpieza_media WHERE pedido_id=o.id;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.aja_admin_eliminar_prueba(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_eliminar_prueba(uuid,text,text) TO authenticated;

-- Apartar cualquier pedido de las vistas de trabajo. No cambia la etapa,
-- no concilia/cancela pagos y permite restaurar desde el archivo.
CREATE OR REPLACE FUNCTION public.aja_admin_retirar_pedido(p_pedido uuid,p_referencia text,p_borrar_fotos boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos; n integer:=0;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND OR o.referencia IS DISTINCT FROM p_referencia OR p_borrar_fotos IS NULL THEN RAISE EXCEPTION 'Pedido inválido'; END IF;
 IF p_borrar_fotos THEN
  IF o.estado NOT IN ('entregada','cancelada') OR EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=o.id AND estado IN ('creado','pendiente','en_disputa')) THEN
   RAISE EXCEPTION 'Las fotografías sólo se eliminan al cerrar el pedido y conciliar los cobros.';
  END IF;
  -- No eliminar comprobantes ni fotos vinculadas con evidencia de un pago.
  INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
  SELECT o.id,m.cloudinary_public_id,m.cloudinary_delivery_type FROM public.aja_media m
  WHERE m.pedido_id=o.id AND m.categoria IN ('referencia','avance','terminada') AND m.pago_id IS NULL
    AND NOT EXISTS(SELECT 1 FROM public.aja_portal_cobros c WHERE c.comprobante_id=m.id)
    AND NOT EXISTS(SELECT 1 FROM public.aja_media x WHERE x.cloudinary_public_id=m.cloudinary_public_id AND x.cloudinary_delivery_type=m.cloudinary_delivery_type AND (x.pedido_id<>o.id OR x.categoria='comprobante' OR x.pago_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.aja_portal_cobros c WHERE c.comprobante_id=x.id)))
    AND NOT EXISTS(SELECT 1 FROM public.aja_solicitudes_web_fotos f JOIN public.aja_solicitudes_web s ON s.id=f.solicitud_id WHERE f.cloudinary_public_id=m.cloudinary_public_id AND s.pedido_id IS DISTINCT FROM o.id)
  ON CONFLICT DO NOTHING;
  DELETE FROM public.aja_solicitudes_web_fotos f USING public.aja_solicitudes_web s,public.aja_limpieza_media l
  WHERE f.solicitud_id=s.id AND s.pedido_id=o.id AND l.pedido_id=o.id AND l.public_id=f.cloudinary_public_id AND l.delivery_type='authenticated';
  DELETE FROM public.aja_media m USING public.aja_limpieza_media l
  WHERE m.pedido_id=o.id AND l.pedido_id=o.id AND l.public_id=m.cloudinary_public_id AND l.delivery_type=m.cloudinary_delivery_type
   AND m.categoria IN ('referencia','avance','terminada') AND m.pago_id IS NULL AND NOT EXISTS(SELECT 1 FROM public.aja_portal_cobros c WHERE c.comprobante_id=m.id);
  GET DIAGNOSTICS n=ROW_COUNT;
 END IF;
 UPDATE public.aja_pedidos SET archivado_en=coalesce(archivado_en,now()),actualizado_en=clock_timestamp() WHERE id=o.id;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(o.id,'pedido_archivado',jsonb_build_object('fotos_operativas_retiradas',n,'estado_conservado',o.estado),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',o.id)
 ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp(),error_resumido=NULL;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.aja_admin_retirar_pedido(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_retirar_pedido(uuid,text,boolean) TO authenticated;
COMMIT;
SELECT 'Limpieza flexible instalada. No se ha borrado ningún pedido.' AS resultado;
