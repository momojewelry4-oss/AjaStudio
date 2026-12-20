-- Fase 2 — panel privado. Ejecutar solo después de la fase 1.
BEGIN;
CREATE FUNCTION public.aja_admin_avanzar(p_pedido uuid, p_desde text, p_hacia text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  o public.aja_pedidos%ROWTYPE;
  pagado bigint;
  minimo bigint;
  pasos text[] := ARRAY['por_confirmar','modelando','imprimiendo','pintando','acabados','lista','enviada','entregada'];
BEGIN
  IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
  SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
  IF o.estado<>p_desde THEN RAISE EXCEPTION 'El pedido cambió. Actualiza la página.'; END IF;
  IF array_position(pasos,p_desde) IS NULL OR array_position(pasos,p_hacia) IS DISTINCT FROM array_position(pasos,p_desde)+1 THEN
    RAISE EXCEPTION 'Solo se permite avanzar a la siguiente etapa';
  END IF;
  SELECT pagado_cop INTO pagado FROM public.aja_saldos WHERE pedido_id=p_pedido;
  IF p_desde='por_confirmar' THEN
    IF o.por_cotizar OR o.total_cop IS NULL THEN RAISE EXCEPTION 'Confirma primero el precio de la creación'; END IF;
    minimo := CASE WHEN o.plan_pago='completo' THEN o.total_cop ELSE (o.total_cop+1)/2 END;
    IF COALESCE(pagado,0)<minimo THEN RAISE EXCEPTION 'Falta confirmar el pago inicial'; END IF;
  END IF;
  IF p_hacia='enviada' AND (o.total_cop IS NULL OR COALESCE(pagado,0)<o.total_cop) THEN
    RAISE EXCEPTION 'El saldo debe estar confirmado antes del envío';
  END IF;
  UPDATE public.aja_pedidos SET estado=p_hacia,
    saldo_habilitado=CASE WHEN p_hacia='lista' THEN true ELSE saldo_habilitado END,
    actualizado_en=now() WHERE id=p_pedido;
  INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id)
   VALUES (p_pedido,'avance_produccion',jsonb_build_object('desde',p_desde,'hacia',p_hacia),auth.uid());
  INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p_pedido)
   ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
  RETURN p_hacia;
END; $$;
REVOKE ALL ON FUNCTION public.aja_admin_avanzar(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_avanzar(uuid,text,text) TO authenticated;

CREATE FUNCTION public.aja_admin_bloquear(p_desde date,p_hasta date,p_motivo text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r uuid;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_desde IS NULL OR p_hasta IS NULL OR p_hasta<p_desde OR p_hasta-p_desde>366 THEN RAISE EXCEPTION 'Rango de fechas inválido (máximo un año)'; END IF;
 IF length(COALESCE(p_motivo,''))>200 THEN RAISE EXCEPTION 'Motivo demasiado largo'; END IF;
 INSERT INTO public.aja_bloqueos(desde,hasta,motivo) VALUES(p_desde,p_hasta,nullif(btrim(p_motivo),'')) RETURNING id INTO r;
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('bloqueo',r);
 RETURN r;
END; $$;
REVOKE ALL ON FUNCTION public.aja_admin_bloquear(date,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_bloquear(date,date,text) TO authenticated;

CREATE FUNCTION public.aja_admin_desbloquear(p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 DELETE FROM public.aja_bloqueos WHERE id=p_id;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id,estado) VALUES('bloqueo',p_id,'pendiente')
 ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.aja_admin_desbloquear(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_desbloquear(uuid) TO authenticated;
COMMIT;

-- Se espera: 3 funciones. No crea usuario, pedidos ni pagos.
SELECT count(*) AS funciones_panel
FROM pg_proc JOIN pg_namespace n ON pg_proc.pronamespace=n.oid
WHERE n.nspname='public' AND proname IN ('aja_admin_avanzar','aja_admin_bloquear','aja_admin_desbloquear');
