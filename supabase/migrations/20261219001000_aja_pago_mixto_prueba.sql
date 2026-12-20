-- AJÁ STUDIO · fase 10: enlace mixto Mercado Pago / Bre-B, SOLO PRUEBA.
-- Los enlaces previos de MP o Bre-B siguen siendo independientes; sólo los
-- nuevos enlaces mixtos comparten las fases y el saldo de la simulación.
-- Nunca actualiza pagos, pedidos, producción, clientes ni Sheets reales.
BEGIN;
ALTER TABLE public.aja_mp_sesiones_prueba ADD COLUMN IF NOT EXISTS mixto boolean NOT NULL DEFAULT false;
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS medio text NOT NULL DEFAULT 'mercadopago' CHECK(medio IN ('mercadopago','breb'));
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS cloudinary_public_id text UNIQUE;
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS breb_revisado_en timestamptz;
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS breb_revisado_por uuid REFERENCES auth.users(id);
ALTER TABLE public.aja_mp_intentos_prueba ADD COLUMN IF NOT EXISTS breb_referencia text;
-- Sustituir la restricción original (sólo aceptaba el ID de MP).
DO $restriccion$
DECLARE c record;
BEGIN
 FOR c IN SELECT conname FROM pg_catalog.pg_constraint WHERE conrelid='public.aja_mp_intentos_prueba'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%mp_order_id%' AND pg_get_constraintdef(oid) LIKE '%aprobado%' AND conname<>'aja_mixto_evidencia'
 LOOP
  EXECUTE format('ALTER TABLE public.aja_mp_intentos_prueba DROP CONSTRAINT %I',c.conname);
 END LOOP;
END;
$restriccion$;
ALTER TABLE public.aja_mp_intentos_prueba DROP CONSTRAINT IF EXISTS aja_mixto_evidencia;
ALTER TABLE public.aja_mp_intentos_prueba ADD CONSTRAINT aja_mixto_evidencia CHECK (
 (medio='mercadopago' AND cloudinary_public_id IS NULL AND breb_revisado_en IS NULL AND breb_revisado_por IS NULL AND breb_referencia IS NULL
  AND (estado<>'aprobado' OR (mp_order_id IS NOT NULL AND consultado_en IS NOT NULL)))
 OR (medio='breb' AND recargo_cop=0 AND mp_order_id IS NULL AND checkout_url IS NULL AND webhook_en IS NULL AND mp_actualizado_en IS NULL
  AND estado IN ('creado','pendiente','aprobado','rechazado')
  AND (estado='creado' OR cloudinary_public_id IS NOT NULL)
  AND (estado NOT IN ('aprobado','rechazado') OR (breb_revisado_en IS NOT NULL AND breb_revisado_por IS NOT NULL))
  AND (estado<>'aprobado' OR (breb_referencia IS NOT NULL AND length(breb_referencia)>=3)))
);
-- Reserva atómica de una única fase: se bloquea la sesión mientras se decide.
-- El método queda congelado al preparar un cobro o reservar un comprobante.
CREATE OR REPLACE FUNCTION public.aja_mp_prueba_preparar(p_sesion uuid,p_finalidad text,p_total_cop bigint,p_medio text)
RETURNS public.aja_mp_intentos_prueba LANGUAGE plpgsql SET search_path='' AS $preparar$
DECLARE s public.aja_mp_sesiones_prueba%ROWTYPE; i public.aja_mp_intentos_prueba%ROWTYPE; f text; m bigint; r bigint;
BEGIN
 IF p_medio IS NULL OR p_medio NOT IN ('mercadopago','breb') THEN RAISE EXCEPTION 'Medio inválido'; END IF;
 SELECT * INTO s FROM public.aja_mp_sesiones_prueba WHERE id=p_sesion AND expira_en>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace de prueba vencido'; END IF;
 IF NOT s.mixto AND p_medio<>'mercadopago' THEN RAISE EXCEPTION 'Este enlace solo admite Mercado Pago'; END IF;
 f:=CASE WHEN s.plan_pago='completo' THEN 'completo' ELSE 'anticipo' END;
 m:=CASE WHEN s.plan_pago='completo' THEN s.total_cop ELSE (s.total_cop+1)/2 END;
 SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE sesion_id=s.id AND finalidad=f;
 IF FOUND AND i.estado='aprobado' THEN
  IF f='completo' THEN RAISE EXCEPTION 'Pedido de prueba pagado'; END IF;
  f:='saldo'; m:=s.total_cop-i.monto_cop;
  SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE sesion_id=s.id AND finalidad=f;
 END IF;
 IF i.id IS NOT NULL THEN
  -- Reintentar MP conserva la misma orden y clave idempotente.
  -- Nunca se puede abrir otro método mientras existe una reserva o pago.
  IF p_medio<>'mercadopago' OR i.medio IS DISTINCT FROM p_medio OR i.estado NOT IN ('creado','pendiente') OR i.finalidad IS DISTINCT FROM p_finalidad OR i.monto_cop+i.recargo_cop IS DISTINCT FROM p_total_cop THEN
   RAISE EXCEPTION 'Ya hay un cobro en curso o cambió el saldo. Actualiza la página';
  END IF;
  RETURN i;
 END IF;
 -- Si el anticipo MP dejó de estar aprobado (reembolso/disputa), no crear saldo.
 IF EXISTS(SELECT 1 FROM public.aja_mp_intentos_prueba WHERE sesion_id=s.id AND estado IN ('rechazado','cancelado','vencido','reembolsado','revision')) THEN
  RAISE EXCEPTION 'Simulación en revisión';
 END IF;
 r:=CASE WHEN p_medio='breb' THEN 0 ELSE (m*s.recargo_bps+5000)/10000 END;
 IF f IS DISTINCT FROM p_finalidad OR m+r IS DISTINCT FROM p_total_cop THEN RAISE EXCEPTION 'La cotización cambió. Actualiza la página'; END IF;
 INSERT INTO public.aja_mp_intentos_prueba(sesion_id,finalidad,monto_cop,recargo_cop,medio)
 VALUES(s.id,f,m,r,p_medio) RETURNING * INTO i;
 RETURN i;
END;
$preparar$;
REVOKE ALL ON FUNCTION public.aja_mp_prueba_preparar(uuid,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_mp_prueba_preparar(uuid,text,bigint,text) TO service_role;
-- La versión previa queda bloqueada para impedir que un servidor desactualizado
-- reserve una fase sin tener en cuenta el método. Terminar despliegue enseguida.
REVOKE EXECUTE ON FUNCTION public.aja_mp_prueba_preparar(uuid,text,bigint) FROM service_role;

CREATE OR REPLACE FUNCTION public.aja_admin_mixto_breb_prueba_revisar(p_id uuid,p_aprobar boolean,p_verificado boolean,p_referencia text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $revisar$
DECLARE i public.aja_mp_intentos_prueba%ROWTYPE; r text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_aprobar IS NULL THEN RAISE EXCEPTION 'Decisión inválida'; END IF;
 r:=trim(COALESCE(p_referencia,''));
 IF p_aprobar AND (p_verificado IS DISTINCT FROM true OR length(r) NOT BETWEEN 3 AND 100) THEN RAISE EXCEPTION 'Confirma el ingreso simulado e indica la referencia'; END IF;
 SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE id=p_id AND medio='breb' FOR UPDATE;
 IF NOT FOUND OR i.estado<>'pendiente' OR i.cloudinary_public_id IS NULL THEN RAISE EXCEPTION 'Comprobante no pendiente'; END IF;
 UPDATE public.aja_mp_intentos_prueba SET estado=CASE WHEN p_aprobar THEN 'aprobado' ELSE 'rechazado' END,
 breb_revisado_en=now(),breb_revisado_por=auth.uid(),breb_referencia=CASE WHEN p_aprobar THEN r ELSE NULL END WHERE id=p_id;
END;
$revisar$;
REVOKE ALL ON FUNCTION public.aja_admin_mixto_breb_prueba_revisar(uuid,boolean,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_mixto_breb_prueba_revisar(uuid,boolean,boolean,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.aja_admin_mp_prueba_estado(p_pedido uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $resumen$
DECLARE s public.aja_mp_sesiones_prueba%ROWTYPE; pruebas jsonb; pagado bigint; recargos bigint;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM public.aja_mp_sesiones_prueba WHERE pedido_id=p_pedido ORDER BY creado_en DESC,id DESC LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',i.id,'medio',i.medio,'finalidad',i.finalidad,'monto_cop',i.monto_cop,'recargo_cop',i.recargo_cop,'total_cobro_cop',i.monto_cop+i.recargo_cop,'estado',i.estado,'webhook_en',i.webhook_en,'consultado_en',i.consultado_en,'mp_order_id',i.mp_order_id,'revisado_en',i.breb_revisado_en) ORDER BY i.creado_en),'[]'::jsonb),
 COALESCE(sum(CASE WHEN i.estado='aprobado' THEN i.monto_cop ELSE 0 END),0)::bigint,
 COALESCE(sum(CASE WHEN i.estado='aprobado' THEN i.recargo_cop ELSE 0 END),0)::bigint
 INTO pruebas,pagado,recargos FROM public.aja_mp_intentos_prueba i WHERE i.sesion_id=s.id;
 RETURN jsonb_build_object('modo','prueba','mixto',s.mixto,'creado_en',s.creado_en,'expira_en',s.expira_en,'total_cop',s.total_cop,'recargo_bps',s.recargo_bps,'pagado_cop',pagado,'recargo_pagado_cop',recargos,'total_cobrado_cop',pagado+recargos,'saldo_cop',s.total_cop-pagado,'intentos',pruebas);
END;
$resumen$;
REVOKE ALL ON FUNCTION public.aja_admin_mp_prueba_estado(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_mp_prueba_estado(uuid) TO authenticated;
COMMIT;
SELECT 'Pagos mixtos de prueba instalados. Un saldo por enlace, sin cobros reales.' AS resultado;
