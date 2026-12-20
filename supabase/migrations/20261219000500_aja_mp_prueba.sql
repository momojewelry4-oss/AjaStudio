-- AJÁ STUDIO | Fase 5. Mercado Pago: SOLO PRUEBAS.
-- No modifica pedidos, clientes, pagos reales, producción ni la cola de Sheets.
BEGIN;
CREATE TABLE IF NOT EXISTS public.aja_mp_sesiones_prueba (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.aja_pedidos(id) ON DELETE CASCADE,
  referencia text NOT NULL,
  total_cop bigint NOT NULL CHECK(total_cop BETWEEN 2 AND 999999999),
  plan_pago text NOT NULL CHECK(plan_pago IN ('anticipo','completo')),
  token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[0-9a-f]{64}$'),
  creado_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
CREATE TABLE IF NOT EXISTS public.aja_mp_intentos_prueba (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sesion_id uuid NOT NULL REFERENCES public.aja_mp_sesiones_prueba(id) ON DELETE CASCADE,
  finalidad text NOT NULL CHECK(finalidad IN ('anticipo','saldo','completo')),
  monto_cop bigint NOT NULL CHECK(monto_cop > 0),
  estado text NOT NULL DEFAULT 'creado' CHECK(estado IN ('creado','pendiente','aprobado','rechazado','cancelado','vencido','reembolsado','revision')),
  mp_order_id text UNIQUE,
  checkout_url text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  consultado_en timestamptz,
  UNIQUE(sesion_id,finalidad),
  CHECK(estado <> 'aprobado' OR (mp_order_id IS NOT NULL AND consultado_en IS NOT NULL))
);
ALTER TABLE public.aja_mp_sesiones_prueba ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aja_mp_intentos_prueba ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aja_mp_sesiones_prueba,public.aja_mp_intentos_prueba FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.aja_mp_sesiones_prueba,public.aja_mp_intentos_prueba TO service_role;

-- Un cobro por fase: las solicitudes simultáneas comparten la misma clave idempotente.
CREATE OR REPLACE FUNCTION public.aja_mp_prueba_preparar(p_sesion uuid)
RETURNS public.aja_mp_intentos_prueba
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE s public.aja_mp_sesiones_prueba; i public.aja_mp_intentos_prueba; f text; m bigint;
BEGIN
  SELECT * INTO s FROM public.aja_mp_sesiones_prueba WHERE id=p_sesion AND expira_en>now() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Enlace de prueba vencido'; END IF;
  f:=CASE WHEN s.plan_pago='completo' THEN 'completo' ELSE 'anticipo' END;
  m:=CASE WHEN s.plan_pago='completo' THEN s.total_cop ELSE (s.total_cop+1)/2 END;
  SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE sesion_id=s.id AND finalidad=f;
  IF FOUND THEN
    IF i.estado<>'aprobado' THEN RETURN i; END IF;
    IF f='completo' THEN RETURN i; END IF;
    f:='saldo'; m:=s.total_cop-i.monto_cop;
    SELECT * INTO i FROM public.aja_mp_intentos_prueba WHERE sesion_id=s.id AND finalidad=f;
    IF FOUND THEN RETURN i; END IF;
  END IF;
  INSERT INTO public.aja_mp_intentos_prueba(sesion_id,finalidad,monto_cop)
    VALUES(s.id,f,m) RETURNING * INTO i;
  RETURN i;
END; $$;
REVOKE ALL ON FUNCTION public.aja_mp_prueba_preparar(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_mp_prueba_preparar(uuid) TO service_role;
COMMIT;
SELECT 'Mercado Pago: tablas de prueba instaladas. Sin cambios en pagos reales.' AS resultado;
