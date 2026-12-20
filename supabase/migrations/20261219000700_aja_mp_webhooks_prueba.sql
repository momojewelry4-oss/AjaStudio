-- AJÁ STUDIO | Fase 7: notificaciones y seguimiento AUTOMÁTICO SOLO DE PRUEBAS.
-- No se modifica aja_pagos, la producción, clientes ni la sincronización de Sheets.
BEGIN;
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS mp_actualizado_en timestamptz;
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS webhook_en timestamptz;

-- Exclusivo del servidor: un resultado de la API autenticada, por intento.
-- Bloqueo y comparación de versiones impiden que una notificación antigua
-- revierta un resultado confirmado por otra solicitud.
CREATE OR REPLACE FUNCTION public.aja_mp_prueba_resultado(
 p_intento uuid,p_order text,p_estado text,p_observado timestamptz,
 p_mp_actualizado timestamptz,p_webhook boolean
) RETURNS void LANGUAGE plpgsql SET search_path='' AS $resultado$
DECLARE i public.aja_mp_intentos_prueba%ROWTYPE; aceptar boolean; estado_nuevo text;
BEGIN
 IF p_estado IS NULL OR p_estado NOT IN ('pendiente','aprobado','rechazado','cancelado','vencido','reembolsado','revision') OR p_observado IS NULL OR p_webhook IS NULL THEN
  RAISE EXCEPTION 'Resultado inválido';
 END IF;
 SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE id=p_intento FOR UPDATE;
 IF NOT FOUND OR i.mp_order_id IS NULL OR i.mp_order_id IS DISTINCT FROM p_order THEN RAISE EXCEPTION 'Orden no coincide'; END IF;
 aceptar:=CASE
  WHEN i.mp_actualizado_en IS NOT NULL AND p_mp_actualizado IS NOT NULL THEN p_mp_actualizado>i.mp_actualizado_en OR (p_mp_actualizado=i.mp_actualizado_en AND (i.consultado_en IS NULL OR p_observado>=i.consultado_en))
  WHEN i.mp_actualizado_en IS NOT NULL THEN false
  ELSE i.consultado_en IS NULL OR p_observado>=i.consultado_en
 END;
 estado_nuevo:=CASE WHEN aceptar THEN p_estado ELSE i.estado END;
 -- No permitir que una respuesta intermedia sin pago invalide un aprobado
 -- por simple desorden; un conflicto más reciente exige revisión.
 IF aceptar AND i.estado='aprobado' AND p_estado IN ('pendiente','rechazado','cancelado','vencido') THEN
  estado_nuevo:=CASE WHEN p_mp_actualizado IS NOT NULL AND i.mp_actualizado_en IS NOT NULL AND p_mp_actualizado>i.mp_actualizado_en THEN 'revision' ELSE 'aprobado' END;
 END IF;
 IF aceptar AND i.estado='reembolsado' AND p_estado<>'reembolsado' THEN estado_nuevo:='revision'; END IF;
 UPDATE public.aja_mp_intentos_prueba SET
  estado=estado_nuevo,
  consultado_en=GREATEST(i.consultado_en,p_observado),
  mp_actualizado_en=CASE WHEN aceptar THEN COALESCE(p_mp_actualizado,i.mp_actualizado_en) ELSE i.mp_actualizado_en END,
  webhook_en=CASE WHEN p_webhook THEN GREATEST(i.webhook_en,p_observado) ELSE i.webhook_en END
 WHERE id=p_intento;
END;
$resultado$;
REVOKE ALL ON FUNCTION public.aja_mp_prueba_resultado(uuid,text,text,timestamptz,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_mp_prueba_resultado(uuid,text,text,timestamptz,timestamptz,boolean) TO service_role;

-- Resumen de la última simulación en Mi taller. No expone hashes, tokens ni
-- enlaces a la pasarela; solo un administrador autenticado puede consultarlo.
CREATE OR REPLACE FUNCTION public.aja_admin_mp_prueba_estado(p_pedido uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $resumen$
DECLARE s public.aja_mp_sesiones_prueba%ROWTYPE; pruebas jsonb; pagado bigint;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM public.aja_mp_sesiones_prueba WHERE pedido_id=p_pedido ORDER BY creado_en DESC,id DESC LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('finalidad',i.finalidad,'monto_cop',i.monto_cop,'estado',i.estado,'webhook_en',i.webhook_en,'consultado_en',i.consultado_en,'mp_order_id',i.mp_order_id) ORDER BY i.creado_en),'[]'::jsonb),
 COALESCE(sum(CASE WHEN i.estado='aprobado' THEN i.monto_cop ELSE 0 END),0)::bigint
 INTO pruebas,pagado FROM public.aja_mp_intentos_prueba i WHERE i.sesion_id=s.id;
 RETURN jsonb_build_object('modo','prueba','creado_en',s.creado_en,'expira_en',s.expira_en,'total_cop',s.total_cop,'pagado_cop',pagado,'saldo_cop',s.total_cop-pagado,'intentos',pruebas);
END;
$resumen$;
REVOKE ALL ON FUNCTION public.aja_admin_mp_prueba_estado(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_mp_prueba_estado(uuid) TO authenticated;
COMMIT;
SELECT 'Notificaciones de prueba preparadas. Sin cambios en pagos reales.' AS resultado;
