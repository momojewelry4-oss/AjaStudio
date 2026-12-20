-- AJÁ STUDIO | Fase 8: recargo comercial del 5% SOLO en Mercado Pago de prueba.
-- No modifica pedidos, pagos reales, clientes, producción ni Sheets.
BEGIN;
-- Los enlaces anteriores conservan la tarifa original de cero.
ALTER TABLE public.aja_mp_sesiones_prueba ADD COLUMN IF NOT EXISTS recargo_bps integer NOT NULL DEFAULT 0 CHECK(recargo_bps BETWEEN 0 AND 10000);
-- CONFIGURACIÓN: 500 puntos básicos = 5%. Afecta solo a los enlaces nuevos.
ALTER TABLE public.aja_mp_sesiones_prueba ALTER COLUMN recargo_bps SET DEFAULT 500;
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS recargo_cop bigint NOT NULL DEFAULT 0 CHECK(recargo_cop>=0 AND recargo_cop<=monto_cop);

-- La preparación exige la fase y el importe que el cliente acaba de ver.
-- La tasa se guarda en la sesión y el recargo en cada intento, sin recalcular
-- pedidos existentes ni cambiar la clave idempotente de cobros anteriores.
CREATE OR REPLACE FUNCTION public.aja_mp_prueba_preparar(p_sesion uuid,p_finalidad text,p_total_cop bigint)
RETURNS public.aja_mp_intentos_prueba
LANGUAGE plpgsql SET search_path='' AS $preparar$
DECLARE s public.aja_mp_sesiones_prueba%ROWTYPE; i public.aja_mp_intentos_prueba%ROWTYPE; f text; m bigint; r bigint;
BEGIN
 SELECT * INTO s FROM public.aja_mp_sesiones_prueba WHERE id=p_sesion AND expira_en>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace de prueba vencido'; END IF;
 f:=CASE WHEN s.plan_pago='completo' THEN 'completo' ELSE 'anticipo' END;
 m:=CASE WHEN s.plan_pago='completo' THEN s.total_cop ELSE (s.total_cop+1)/2 END;
 SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE sesion_id=s.id AND finalidad=f;
 IF FOUND AND i.estado='aprobado' THEN
  IF f='completo' THEN RAISE EXCEPTION 'Pedido de prueba pagado'; END IF;
  f:='saldo'; m:=s.total_cop-i.monto_cop;
  SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE sesion_id=s.id AND finalidad=f;
 END IF;
 IF i.id IS NOT NULL THEN
  IF i.estado NOT IN ('creado','pendiente') OR i.finalidad IS DISTINCT FROM p_finalidad OR i.monto_cop+i.recargo_cop IS DISTINCT FROM p_total_cop THEN
   RAISE EXCEPTION 'La cotización cambió. Actualiza la página';
  END IF;
  RETURN i;
 END IF;
 -- Pesos enteros, redondeo al peso más cercano.
 r:=(m*s.recargo_bps+5000)/10000;
 IF f IS DISTINCT FROM p_finalidad OR m+r IS DISTINCT FROM p_total_cop THEN
  RAISE EXCEPTION 'La cotización cambió. Actualiza la página';
 END IF;
 INSERT INTO public.aja_mp_intentos_prueba(sesion_id,finalidad,monto_cop,recargo_cop) VALUES(s.id,f,m,r) RETURNING * INTO i;
 RETURN i;
END;
$preparar$;
REVOKE ALL ON FUNCTION public.aja_mp_prueba_preparar(uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_mp_prueba_preparar(uuid,text,bigint) TO service_role;
-- Impedir creación con servidor desactualizado durante el despliegue.
REVOKE EXECUTE ON FUNCTION public.aja_mp_prueba_preparar(uuid) FROM service_role;

CREATE OR REPLACE FUNCTION public.aja_admin_mp_prueba_estado(p_pedido uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $resumen$
DECLARE s public.aja_mp_sesiones_prueba%ROWTYPE; pruebas jsonb; pagado bigint; recargos bigint;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM public.aja_mp_sesiones_prueba WHERE pedido_id=p_pedido ORDER BY creado_en DESC,id DESC LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('finalidad',i.finalidad,'monto_cop',i.monto_cop,'recargo_cop',i.recargo_cop,'total_cobro_cop',i.monto_cop+i.recargo_cop,'estado',i.estado,'webhook_en',i.webhook_en,'consultado_en',i.consultado_en,'mp_order_id',i.mp_order_id) ORDER BY i.creado_en),'[]'::jsonb),
 COALESCE(sum(CASE WHEN i.estado='aprobado' THEN i.monto_cop ELSE 0 END),0)::bigint,
 COALESCE(sum(CASE WHEN i.estado='aprobado' THEN i.recargo_cop ELSE 0 END),0)::bigint
 INTO pruebas,pagado,recargos FROM public.aja_mp_intentos_prueba i WHERE i.sesion_id=s.id;
 RETURN jsonb_build_object('modo','prueba','creado_en',s.creado_en,'expira_en',s.expira_en,'total_cop',s.total_cop,'recargo_bps',s.recargo_bps,'pagado_cop',pagado,'recargo_pagado_cop',recargos,'total_cobrado_cop',pagado+recargos,'saldo_cop',s.total_cop-pagado,'intentos',pruebas);
END;
$resumen$;
REVOKE ALL ON FUNCTION public.aja_admin_mp_prueba_estado(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_mp_prueba_estado(uuid) TO authenticated;
COMMIT;
SELECT '5% de Mercado Pago instalado para enlaces NUEVOS de prueba. Sin cambios en pagos reales.' AS resultado;
