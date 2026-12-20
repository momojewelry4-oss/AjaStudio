-- Nueva secuencia de taller: conserva los pedidos anteriores mediante un mapeo explícito.
BEGIN;
ALTER TABLE public.aja_pedidos DROP CONSTRAINT IF EXISTS aja_pedidos_estado_check;
UPDATE public.aja_pedidos SET estado=CASE estado WHEN 'modelando' THEN 'por_imprimir' WHEN 'imprimiendo' THEN 'por_imprimir' WHEN 'lista' THEN 'embalaje' ELSE estado END, actualizado_en=now()
WHERE estado IN ('modelando','imprimiendo','lista');
ALTER TABLE public.aja_pedidos ADD CONSTRAINT aja_pedidos_estado_check CHECK(estado IN ('por_confirmar','por_imprimir','impreso','pintando','acabados','embalaje','esperando_pago','enviada','entregada','cancelada'));
ALTER TABLE public.aja_media ADD COLUMN IF NOT EXISTS etapa text;
-- No se archiva ni se borra nada sin sincronización verificada.
-- Cada evento inmutable tiene su propia entrada, además de la copia actual del pedido.
CREATE OR REPLACE FUNCTION public.aja_encolar_historial() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('historial',NEW.id) ON CONFLICT(entidad,entidad_id) DO NOTHING;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.aja_encolar_historial() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS aja_historial_encolar ON public.aja_historial;
CREATE TRIGGER aja_historial_encolar AFTER INSERT ON public.aja_historial FOR EACH ROW EXECUTE FUNCTION public.aja_encolar_historial();
INSERT INTO public.aja_sync_sheets(entidad,entidad_id) SELECT 'historial',id FROM public.aja_historial ON CONFLICT(entidad,entidad_id) DO NOTHING;
INSERT INTO public.aja_sync_sheets(entidad,entidad_id) SELECT 'pedido',id FROM public.aja_pedidos ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
INSERT INTO public.aja_sync_sheets(entidad,entidad_id) SELECT 'cliente',id FROM public.aja_clientes ON CONFLICT(entidad,entidad_id) DO NOTHING;
INSERT INTO public.aja_sync_sheets(entidad,entidad_id) SELECT 'pago',id FROM public.aja_pagos ON CONFLICT(entidad,entidad_id) DO NOTHING;
INSERT INTO public.aja_sync_sheets(entidad,entidad_id) SELECT 'bloqueo',id FROM public.aja_bloqueos ON CONFLICT(entidad,entidad_id) DO NOTHING;


CREATE OR REPLACE FUNCTION public.aja_admin_avanzar(p_pedido uuid,p_desde text,p_hacia text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos%ROWTYPE; pagado bigint; minimo bigint; siguiente text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
 IF o.estado IS DISTINCT FROM p_desde THEN RAISE EXCEPTION 'El pedido cambió. Actualiza la página.'; END IF;
 SELECT pagado_cop INTO pagado FROM public.aja_saldos WHERE pedido_id=p_pedido;
 pagado:=COALESCE(pagado,0);
 siguiente:=CASE o.estado WHEN 'por_confirmar' THEN 'por_imprimir' WHEN 'por_imprimir' THEN 'impreso' WHEN 'impreso' THEN 'pintando' WHEN 'pintando' THEN 'acabados' WHEN 'acabados' THEN 'embalaje' WHEN 'embalaje' THEN CASE WHEN o.total_cop IS NOT NULL AND pagado>=o.total_cop THEN 'enviada' ELSE 'esperando_pago' END WHEN 'esperando_pago' THEN 'enviada' WHEN 'enviada' THEN 'entregada' ELSE NULL END;
 IF siguiente IS NULL OR p_hacia IS DISTINCT FROM siguiente THEN RAISE EXCEPTION 'La etapa solicitada no es válida. Actualiza la página.'; END IF;
 IF o.estado='por_confirmar' THEN
  IF o.por_cotizar OR o.total_cop IS NULL THEN RAISE EXCEPTION 'Confirma primero el precio de la creación'; END IF;
  minimo:=CASE WHEN o.plan_pago='completo' THEN o.total_cop ELSE (o.total_cop+1)/2 END;
  IF pagado<minimo THEN RAISE EXCEPTION 'Falta confirmar el pago inicial'; END IF;
 END IF;
 IF p_hacia='enviada' AND (o.total_cop IS NULL OR pagado<o.total_cop) THEN RAISE EXCEPTION 'El saldo debe estar confirmado antes del envío'; END IF;
 UPDATE public.aja_pedidos SET estado=p_hacia,saldo_habilitado=CASE WHEN p_hacia IN ('embalaje','esperando_pago') AND pagado<total_cop THEN true WHEN p_hacia='enviada' THEN false ELSE saldo_habilitado END,actualizado_en=now() WHERE id=p_pedido;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(p_pedido,'avance_produccion',jsonb_build_object('desde',p_desde,'hacia',p_hacia),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p_pedido) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 RETURN p_hacia;
END; $$;
REVOKE ALL ON FUNCTION public.aja_admin_avanzar(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_avanzar(uuid,text,text) TO authenticated;
COMMIT;
SELECT 'producción actualizada; cola histórica preparada' AS resultado;
