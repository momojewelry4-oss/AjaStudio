-- Eliminar un pedido de todas las listas operativas, independientemente de su estado.
-- Conserva las referencias de pasarela necesarias para conciliar notificaciones tardías.
BEGIN;
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS eliminado_taller_en timestamptz;
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS eliminado_prueba boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.aja_admin_eliminar_taller(p_pedido uuid,p_referencia text,p_confirmacion text,p_prueba boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos; n integer:=0; ficticios uuid[]; protegido boolean;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND OR o.referencia IS DISTINCT FROM p_referencia OR p_confirmacion IS DISTINCT FROM 'ELIMINAR DEL TALLER' OR p_prueba IS NULL THEN
  RAISE EXCEPTION 'Confirma la eliminacion del pedido correcto';
 END IF;
 IF o.eliminado_taller_en IS NOT NULL THEN RETURN jsonb_build_object('modo','registro_financiero','fotos_pendientes',0); END IF;

 -- El estado "pagado" no impide eliminar una prueba. Sólo preservamos
 -- operaciones externas y sus referencias, incluso cuando no ingresó dinero.
 protegido:=EXISTS(SELECT 1 FROM public.aja_pagos p WHERE p.pedido_id=o.id AND p.proveedor<>'manual_externo')
 OR EXISTS(SELECT 1 FROM public.aja_portal_cobros c JOIN public.aja_pagos p ON p.id=c.pago_id WHERE p.pedido_id=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_pilotos WHERE pedido_id=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_activaciones WHERE pedido_piloto=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_config WHERE pedido_piloto=o.id);
 IF p_prueba AND NOT protegido THEN
  -- No borrar un archivo cuya carga esté en curso; retirar sin bloquear a la administradora.
  PERFORM id FROM public.aja_mp_sesiones_prueba WHERE pedido_id=o.id FOR UPDATE;
  PERFORM id FROM public.aja_breb_sesiones_prueba WHERE pedido_id=o.id FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM public.aja_breb_comprobantes_prueba i JOIN public.aja_breb_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id AND i.estado='cargando' AND i.creado_en>now()-interval '5 minutes')
   AND NOT EXISTS(SELECT 1 FROM public.aja_mp_intentos_prueba i JOIN public.aja_mp_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id AND i.medio='breb' AND i.estado='creado' AND i.creado_en>now()-interval '5 minutes') THEN
   BEGIN
    n:=public.aja_admin_eliminar_prueba(o.id,o.referencia,'PRUEBA SIN DINERO REAL');
    RETURN jsonb_build_object('modo','eliminado','fotos_pendientes',n);
   EXCEPTION WHEN foreign_key_violation THEN
    -- Si existe una nueva dependencia no prevista, preservar el registro técnico.
    NULL;
   END;
  END IF;
 END IF;

 IF p_prueba THEN
  -- La administradora declara que los abonos introducidos a mano son ficticios.
  -- Bre-B del portal usa manual_externo: NO tocar si está vinculado a un cobro.
  SELECT coalesce(array_agg(p.id),'{}'::uuid[]) INTO ficticios FROM public.aja_pagos p
   WHERE p.pedido_id=o.id AND p.proveedor='manual_externo'
   AND NOT EXISTS(SELECT 1 FROM public.aja_portal_cobros c WHERE c.pago_id=p.id)
   AND NOT EXISTS(SELECT 1 FROM public.aja_portal_cobros c JOIN public.aja_media m ON m.id=c.comprobante_id WHERE m.pago_id=p.id);
  UPDATE public.aja_media SET pago_id=NULL WHERE pago_id=ANY(ficticios);
  INSERT INTO public.aja_sync_sheets(entidad,entidad_id) SELECT 'pago',unnest(ficticios)
   ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp(),error_resumido=NULL;
  DELETE FROM public.aja_pagos WHERE id=ANY(ficticios);
  UPDATE public.aja_accesos_pedido SET revocado_en=coalesce(revocado_en,now()) WHERE pedido_id=o.id;
  UPDATE public.aja_codigos_pedido SET revocado_en=coalesce(revocado_en,now()) WHERE pedido_id=o.id;
  UPDATE public.aja_mp_sesiones_prueba SET expira_en=least(expira_en,now()) WHERE pedido_id=o.id;
  UPDATE public.aja_breb_sesiones_prueba SET expira_en=least(expira_en,now()) WHERE pedido_id=o.id;
 END IF;
 UPDATE public.aja_pedidos SET eliminado_taller_en=now(),eliminado_prueba=p_prueba,
   archivado_en=coalesce(archivado_en,now()),saldo_habilitado=CASE WHEN p_prueba THEN false ELSE saldo_habilitado END,
   actualizado_en=clock_timestamp() WHERE id=o.id;
 DELETE FROM public.aja_avisos_taller WHERE enviado_en IS NULL AND ((tipo='pedido' AND entidad_id=o.id) OR (tipo='solicitud' AND entidad_id IN (SELECT id FROM public.aja_solicitudes_web WHERE pedido_id=o.id)));
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id)
  VALUES(o.id,'pedido_eliminado_taller',jsonb_build_object('prueba',p_prueba,'abonos_manuales_ficticios_eliminados',coalesce(cardinality(ficticios),0),'estado_conservado',o.estado),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',o.id)
  ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp(),error_resumido=NULL;
 RETURN jsonb_build_object('modo','registro_financiero','fotos_pendientes',0,'abonos_ficticios',coalesce(cardinality(ficticios),0));
END $$;
REVOKE ALL ON FUNCTION public.aja_admin_eliminar_taller(uuid,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_eliminar_taller(uuid,text,text,boolean) TO authenticated;

-- Las pruebas retiradas no pueden generar nuevos cobros reales.
CREATE OR REPLACE FUNCTION public.aja_portal_permite(p_pedido uuid,p_medio text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $f$
 SELECT coalesce((SELECT c.habilitado AND EXISTS(SELECT 1 FROM public.aja_pedidos o WHERE o.id=p_pedido AND NOT o.eliminado_prueba)
 AND (c.modo='operativo' OR (c.modo='piloto' AND c.pedido_piloto=p_pedido AND EXISTS(SELECT 1 FROM public.aja_pedidos o WHERE o.id=p_pedido AND NOT o.por_cotizar AND o.total_cop BETWEEN 1 AND 20000)))
 AND ((p_medio='mercadopago' AND c.mercado_pago) OR (p_medio='breb' AND c.breb))
 FROM public.aja_portal_config c WHERE c.id=true),false);
$f$;
REVOKE ALL ON FUNCTION public.aja_portal_permite(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_permite(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.aja_admin_solicitudes_web_listar()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $listar$
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(row_to_json(q) ORDER BY q.creado_en DESC) FROM (
 SELECT s.id,s.referencia,s.estado,s.creado_en,s.expira_en,s.recibido_en,s.cotizacion,s.datos,s.plan_pago,p.referencia referencia_pedido,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'posicion',f.posicion,'numero',f.numero,'estado',f.estado) ORDER BY f.posicion,f.numero) FROM public.aja_solicitudes_web_fotos f WHERE f.solicitud_id=s.id),'[]'::jsonb) fotos
 FROM public.aja_solicitudes_web s LEFT JOIN public.aja_pedidos p ON p.id=s.pedido_id WHERE s.estado<>'descartada' AND p.eliminado_taller_en IS NULL ORDER BY (s.estado IN ('recibida','cargando','descartando')) DESC,s.creado_en DESC LIMIT 40) q),'[]'::jsonb);
END;
$listar$;
REVOKE ALL ON FUNCTION public.aja_admin_solicitudes_web_listar() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_solicitudes_web_listar() TO authenticated;
COMMIT;
NOTIFY pgrst, 'reload schema';
SELECT 'Eliminacion del taller instalada. No se ha borrado ningun pedido.' AS resultado;
