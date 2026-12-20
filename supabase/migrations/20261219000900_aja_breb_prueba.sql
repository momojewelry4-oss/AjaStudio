-- AJÁ STUDIO · Bre-B Bancolombia. Fase de PRUEBAS exclusivamente.
-- Tablas aisladas: sin emisión de pagos reales, sin modificación de clientes,
-- pedidos, producción, Sheets o simulaciones de Mercado Pago.
BEGIN;
CREATE TABLE IF NOT EXISTS public.aja_breb_config (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 llave text NOT NULL CHECK(length(llave) BETWEEN 2 AND 100),
 titular text NOT NULL CHECK(length(titular) BETWEEN 2 AND 120),
 actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.aja_breb_sesiones_prueba (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pedido_id uuid NOT NULL REFERENCES public.aja_pedidos(id) ON DELETE CASCADE,
 referencia text NOT NULL,
 total_cop bigint NOT NULL CHECK(total_cop BETWEEN 2 AND 999999999),
 plan_pago text NOT NULL CHECK(plan_pago IN ('anticipo','completo')),
 token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 creado_en timestamptz NOT NULL DEFAULT now(),
 expira_en timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
CREATE TABLE IF NOT EXISTS public.aja_breb_comprobantes_prueba (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sesion_id uuid NOT NULL REFERENCES public.aja_breb_sesiones_prueba(id) ON DELETE CASCADE,
 finalidad text NOT NULL CHECK(finalidad IN ('anticipo','saldo','completo')),
 monto_cop bigint NOT NULL CHECK(monto_cop>0),
 estado text NOT NULL DEFAULT 'cargando' CHECK(estado IN ('cargando','pendiente','aprobado','rechazado')),
 cloudinary_public_id text UNIQUE,
 creado_en timestamptz NOT NULL DEFAULT now(),
 revisado_en timestamptz,
 revisado_por uuid REFERENCES auth.users(id),
 referencia_revision text,
 UNIQUE(sesion_id,finalidad),
 CHECK(estado='cargando' OR cloudinary_public_id IS NOT NULL),
 CHECK(estado NOT IN ('aprobado','rechazado') OR (revisado_en IS NOT NULL AND revisado_por IS NOT NULL)),
 CHECK(estado<>'aprobado' OR (referencia_revision IS NOT NULL AND length(referencia_revision)>=3))
);
ALTER TABLE public.aja_breb_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aja_breb_sesiones_prueba ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aja_breb_comprobantes_prueba ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aja_breb_config,public.aja_breb_sesiones_prueba,public.aja_breb_comprobantes_prueba FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.aja_breb_config,public.aja_breb_sesiones_prueba,public.aja_breb_comprobantes_prueba TO service_role;

-- Reserva atómica: cada fase acepta como máximo un comprobante, siempre por
-- el importe calculado en el servidor. Jamás acepta un monto libre del cliente.
CREATE OR REPLACE FUNCTION public.aja_breb_prueba_reservar(p_sesion uuid,p_finalidad text,p_monto bigint)
RETURNS public.aja_breb_comprobantes_prueba LANGUAGE plpgsql SET search_path='' AS $reservar$
DECLARE s public.aja_breb_sesiones_prueba%ROWTYPE; i public.aja_breb_comprobantes_prueba%ROWTYPE; f text; m bigint;
BEGIN
 SELECT * INTO s FROM public.aja_breb_sesiones_prueba WHERE id=p_sesion AND expira_en>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace vencido'; END IF;
 f:=CASE WHEN s.plan_pago='completo' THEN 'completo' ELSE 'anticipo' END;
 m:=CASE WHEN s.plan_pago='completo' THEN s.total_cop ELSE (s.total_cop+1)/2 END;
 SELECT * INTO i FROM public.aja_breb_comprobantes_prueba WHERE sesion_id=s.id AND finalidad=f;
 IF FOUND THEN
  IF i.estado<>'aprobado' OR f='completo' THEN RAISE EXCEPTION 'Ya existe un comprobante'; END IF;
  f:='saldo'; m:=s.total_cop-i.monto_cop;
  IF EXISTS(SELECT 1 FROM public.aja_breb_comprobantes_prueba WHERE sesion_id=s.id AND finalidad=f) THEN RAISE EXCEPTION 'Ya existe un comprobante'; END IF;
 END IF;
 IF f IS DISTINCT FROM p_finalidad OR m IS DISTINCT FROM p_monto THEN RAISE EXCEPTION 'El importe cambió. Actualiza la página'; END IF;
 INSERT INTO public.aja_breb_comprobantes_prueba(sesion_id,finalidad,monto_cop) VALUES(s.id,f,m) RETURNING * INTO i;
 RETURN i;
END;
$reservar$;
REVOKE ALL ON FUNCTION public.aja_breb_prueba_reservar(uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_breb_prueba_reservar(uuid,text,bigint) TO service_role;

-- Únicamente un administrador autorizado puede revisar. Aprobar jamás crea
-- un pago real: sólo cambia el estado del comprobante de simulación.
CREATE OR REPLACE FUNCTION public.aja_admin_breb_prueba_revisar(p_id uuid,p_aprobar boolean,p_verificado boolean,p_referencia text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $revisar$
DECLARE i public.aja_breb_comprobantes_prueba%ROWTYPE; r text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_aprobar IS NULL THEN RAISE EXCEPTION 'Decisión inválida'; END IF;
 r:=trim(COALESCE(p_referencia,''));
 IF p_aprobar AND (p_verificado IS DISTINCT FROM true OR length(r) NOT BETWEEN 3 AND 100) THEN RAISE EXCEPTION 'Confirma el ingreso simulado e indica una referencia'; END IF;
 SELECT * INTO i FROM public.aja_breb_comprobantes_prueba WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR i.estado<>'pendiente' THEN RAISE EXCEPTION 'Comprobante no pendiente'; END IF;
 UPDATE public.aja_breb_comprobantes_prueba SET estado=CASE WHEN p_aprobar THEN 'aprobado' ELSE 'rechazado' END,
 revisado_en=now(),revisado_por=auth.uid(),referencia_revision=CASE WHEN p_aprobar THEN r ELSE NULL END WHERE id=p_id;
END;
$revisar$;
REVOKE ALL ON FUNCTION public.aja_admin_breb_prueba_revisar(uuid,boolean,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_breb_prueba_revisar(uuid,boolean,boolean,text) TO authenticated;
COMMIT;
SELECT 'Bre-B Bancolombia: pruebas instaladas. No se registró dinero real.' AS resultado;
