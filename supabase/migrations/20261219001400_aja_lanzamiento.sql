-- AJÁ STUDIO · lanzamiento controlado. Requiere 013. No abre cobros ni solicitudes automáticamente.
BEGIN;
-- Conservar las condiciones vigentes del cobro sin almacenar datos de tarjeta.
ALTER TABLE public.aja_portal_cobros ADD COLUMN IF NOT EXISTS condiciones_confirmadas_en timestamptz;
ALTER TABLE public.aja_portal_cobros ADD COLUMN IF NOT EXISTS info_comercial_snapshot jsonb;
ALTER TABLE public.aja_portal_config ADD COLUMN IF NOT EXISTS modo text NOT NULL DEFAULT 'cerrado' CHECK(modo IN ('cerrado','piloto','operativo'));
ALTER TABLE public.aja_portal_config ADD COLUMN IF NOT EXISTS pedido_piloto uuid REFERENCES public.aja_pedidos(id);
ALTER TABLE public.aja_portal_config ADD COLUMN IF NOT EXISTS info_comercial jsonb;
ALTER TABLE public.aja_portal_config ADD COLUMN IF NOT EXISTS solicitudes_publicas boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS public.aja_portal_pilotos (
 pedido_id uuid PRIMARY KEY REFERENCES public.aja_pedidos(id),
 creado_en timestamptz NOT NULL DEFAULT now(),
 creado_por uuid NOT NULL REFERENCES auth.users(id),
 recargo_bps integer NOT NULL CHECK(recargo_bps IN(0,500))
);
CREATE TABLE IF NOT EXISTS public.aja_portal_activaciones (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 autor_id uuid NOT NULL REFERENCES auth.users(id),
 creado_en timestamptz NOT NULL DEFAULT now(),
 modo text NOT NULL, pedido_piloto uuid REFERENCES public.aja_pedidos(id),
 mercado_pago boolean NOT NULL, breb boolean NOT NULL, recargo_bps integer NOT NULL,
 solicitudes_publicas boolean NOT NULL, recargo_confirmado boolean NOT NULL
);
ALTER TABLE public.aja_portal_pilotos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aja_portal_activaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aja_portal_pilotos,public.aja_portal_activaciones FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aja_portal_pilotos TO service_role;
GRANT SELECT,INSERT ON public.aja_portal_activaciones TO service_role;
-- Instalaciones anteriores jamás se convierten implícitamente en modo operativo.
UPDATE public.aja_portal_config SET habilitado=false,mercado_pago=false,breb=false WHERE modo='cerrado';
ALTER TABLE public.aja_solicitudes_web ADD COLUMN IF NOT EXISTS origen_publico boolean NOT NULL DEFAULT false;
ALTER TABLE public.aja_solicitudes_web ALTER COLUMN creado_por DROP NOT NULL;
DO $d$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='aja_solicitudes_origen_ck' AND conrelid='public.aja_solicitudes_web'::regclass) THEN
  ALTER TABLE public.aja_solicitudes_web ADD CONSTRAINT aja_solicitudes_origen_ck CHECK((origen_publico AND creado_por IS NULL) OR (NOT origen_publico AND creado_por IS NOT NULL));
 END IF;
END $d$;
CREATE INDEX IF NOT EXISTS aja_solicitudes_publicas_fecha ON public.aja_solicitudes_web(creado_en) WHERE origen_publico;

CREATE OR REPLACE FUNCTION public.aja_portal_permite(p_pedido uuid,p_medio text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $f$
 SELECT coalesce((SELECT c.habilitado AND
 (c.modo='operativo' OR (c.modo='piloto' AND c.pedido_piloto=p_pedido AND EXISTS(SELECT 1 FROM public.aja_pedidos o WHERE o.id=p_pedido AND NOT o.por_cotizar AND o.total_cop BETWEEN 1 AND 20000)))
 AND ((p_medio='mercadopago' AND c.mercado_pago) OR (p_medio='breb' AND c.breb))
 FROM public.aja_portal_config c WHERE c.id=true),false);
$f$;
REVOKE ALL ON FUNCTION public.aja_portal_permite(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_permite(uuid,text) TO service_role;

-- La evidencia del piloto está en el libro real, no en simulaciones ni en un botón del navegador.
CREATE OR REPLACE FUNCTION public.aja_portal_evidencia(p_recargo integer)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $e$
 SELECT jsonb_build_object(
 'mp',EXISTS(SELECT 1 FROM public.aja_portal_pilotos t JOIN public.aja_pagos p ON p.pedido_id=t.pedido_id JOIN public.aja_portal_cobros x ON x.pago_id=p.id
 WHERE x.medio='mercadopago' AND p.estado='aprobado' AND p.verificado_en IS NOT NULL AND x.webhook_en IS NOT NULL AND p.creado_en>=t.creado_en
 AND p.recargo_cop=(p.monto_cop*p_recargo+5000)/10000 AND p.monto_confirmado_cop=p.monto_cop),
 'breb',EXISTS(SELECT 1 FROM public.aja_portal_pilotos t JOIN public.aja_pagos p ON p.pedido_id=t.pedido_id JOIN public.aja_portal_cobros x ON x.pago_id=p.id
 WHERE x.medio='breb' AND p.estado='aprobado' AND p.verificado_por IS NOT NULL AND x.comprobante_id IS NOT NULL AND p.creado_en>=t.creado_en AND p.monto_confirmado_cop=p.monto_cop)
 );
$e$;
REVOKE ALL ON FUNCTION public.aja_portal_evidencia(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_evidencia(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_portal_info_config(p_admin uuid,p_info jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $info$
DECLARE k text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.aja_administradores WHERE user_id=p_admin) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 IF jsonb_typeof(p_info) IS DISTINCT FROM 'object' OR p_info-'responsable'-'nit'-'direccion'-'correo'-'condiciones'-'privacidad'<>'{}'::jsonb OR octet_length(p_info::text)>24000 THEN RAISE EXCEPTION 'Información comercial inválida'; END IF;
 FOREACH k IN ARRAY ARRAY['responsable','nit','direccion','correo','condiciones','privacidad'] LOOP
  IF jsonb_typeof(p_info->k) IS DISTINCT FROM 'string' OR length(trim(p_info->>k))<(CASE WHEN k IN('condiciones','privacidad') THEN 50 ELSE 2 END) OR length(p_info->>k)>(CASE WHEN k IN('condiciones','privacidad') THEN 9000 ELSE 350 END) THEN RAISE EXCEPTION 'Completa todos los campos y revisa las políticas'; END IF;
 END LOOP;
 IF p_info->>'correo' !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'Correo de contacto inválido'; END IF;
 UPDATE public.aja_portal_config SET info_comercial=p_info,actualizado_en=now() WHERE id=true;
END;
$info$;
REVOKE ALL ON FUNCTION public.aja_portal_info_config(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_info_config(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_portal_configurar(p_admin uuid,p_modo text,p_pedido uuid,p_mp boolean,p_breb boolean,p_recargo integer,p_recargo_confirmado boolean,p_publica boolean,p_confirmacion text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $c$
DECLARE c public.aja_portal_config%ROWTYPE; o public.aja_pedidos%ROWTYPE; ev jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.aja_administradores WHERE user_id=p_admin) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 SELECT * INTO c FROM public.aja_portal_config WHERE id=true FOR UPDATE;
 IF NOT FOUND OR p_modo IS NULL OR p_modo NOT IN('cerrado','piloto','operativo') OR p_publica IS NULL THEN RAISE EXCEPTION 'Configuración inválida'; END IF;
 IF p_modo='cerrado' THEN
  IF p_confirmacion IS DISTINCT FROM 'PAUSAR' THEN RAISE EXCEPTION 'Confirmación requerida'; END IF;
  p_mp:=false;p_breb:=false;p_pedido:=NULL;p_recargo:=c.recargo_bps;p_recargo_confirmado:=false;
 ELSE
  IF c.info_comercial IS NULL THEN RAISE EXCEPTION 'Guarda la información comercial y las políticas revisadas antes de recibir dinero'; END IF;
  IF p_mp IS NULL OR p_breb IS NULL OR NOT(p_mp OR p_breb) OR p_recargo IS NULL OR p_recargo NOT IN(0,500) OR p_recargo_confirmado IS NULL THEN RAISE EXCEPTION 'Selecciona métodos y tarifa'; END IF;
  IF p_mp AND p_recargo=500 AND NOT p_recargo_confirmado THEN RAISE EXCEPTION 'Confirma el permiso contractual para cobrar el recargo, o elige cero por ciento'; END IF;
  IF p_breb AND NOT EXISTS(SELECT 1 FROM public.aja_breb_config WHERE id=true) THEN RAISE EXCEPTION 'Configura la llave Bre-B en el taller'; END IF;
  IF p_modo='piloto' THEN
   IF p_confirmacion IS DISTINCT FROM 'PILOTO' THEN RAISE EXCEPTION 'Confirmación requerida'; END IF;
   SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
   IF NOT FOUND OR o.estado NOT IN('por_confirmar','por_imprimir','impreso','pintando','acabados','embalaje','esperando_pago') OR o.por_cotizar OR o.total_cop IS NULL OR o.total_cop NOT BETWEEN 1 AND 20000 THEN RAISE EXCEPTION 'El piloto requiere un pedido confirmado de máximo $20.000'; END IF;
   -- Un piloto previo puede continuar con su segunda cuota; no reciclar intentos anteriores al piloto.
   IF NOT EXISTS(SELECT 1 FROM public.aja_portal_pilotos WHERE pedido_id=o.id) AND EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=o.id AND estado IN('creado','pendiente','aprobado','en_disputa')) THEN RAISE EXCEPTION 'Crea un pedido nuevo sin pagos previos para el piloto'; END IF;
   INSERT INTO public.aja_portal_pilotos(pedido_id,creado_por,recargo_bps) VALUES(o.id,p_admin,p_recargo) ON CONFLICT(pedido_id) DO NOTHING;
  ELSE
   IF p_confirmacion IS DISTINCT FROM 'ACTIVAR' THEN RAISE EXCEPTION 'Confirmación requerida'; END IF;
   ev:=public.aja_portal_evidencia(p_recargo);
   IF (p_mp AND NOT (ev->>'mp')::boolean) OR (p_breb AND NOT (ev->>'breb')::boolean) THEN RAISE EXCEPTION 'Primero verifica un pago piloto real por cada método seleccionado; Mercado Pago debe recibir su webhook'; END IF;
   p_pedido:=NULL;
  END IF;
 END IF;
 UPDATE public.aja_portal_config SET modo=p_modo,habilitado=p_modo<>'cerrado',mercado_pago=p_mp,breb=p_breb,recargo_bps=p_recargo,pedido_piloto=p_pedido,solicitudes_publicas=p_publica,actualizado_en=now() WHERE id=true;
 INSERT INTO public.aja_portal_activaciones(autor_id,modo,pedido_piloto,mercado_pago,breb,recargo_bps,solicitudes_publicas,recargo_confirmado)
 VALUES(p_admin,p_modo,p_pedido,p_mp,p_breb,p_recargo,p_publica,coalesce(p_recargo_confirmado,false));
 RETURN jsonb_build_object('modo',p_modo,'pedido_piloto',p_pedido);
END;
$c$;
REVOKE ALL ON FUNCTION public.aja_portal_configurar(uuid,text,uuid,boolean,boolean,integer,boolean,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_configurar(uuid,text,uuid,boolean,boolean,integer,boolean,boolean,text) TO service_role;

-- Los cambios de recepción pública son independientes de habilitar dinero real.
CREATE OR REPLACE FUNCTION public.aja_portal_solicitudes_config(p_admin uuid,p_activar boolean)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $s$
BEGIN
 IF p_activar IS NULL OR NOT EXISTS(SELECT 1 FROM public.aja_administradores WHERE user_id=p_admin) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 IF p_activar AND NOT EXISTS(SELECT 1 FROM public.aja_portal_config WHERE id=true AND info_comercial IS NOT NULL) THEN RAISE EXCEPTION 'Guarda primero la información comercial y las políticas'; END IF;
 UPDATE public.aja_portal_config SET solicitudes_publicas=p_activar,actualizado_en=now() WHERE id=true;
END;
$s$;
REVOKE ALL ON FUNCTION public.aja_portal_solicitudes_config(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_solicitudes_config(uuid,boolean) TO service_role;

-- Sólo llamar después de validar Turnstile en servidor. Bloqueo global y máximo 20 enlaces/día.
CREATE OR REPLACE FUNCTION public.aja_solicitud_publica_invitar(p_hash text)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $i$
DECLARE c public.aja_portal_config%ROWTYPE; v uuid;
BEGIN
 IF p_hash IS NULL OR p_hash!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Token inválido'; END IF;
 SELECT * INTO c FROM public.aja_portal_config WHERE id=true FOR UPDATE;
 IF NOT FOUND OR NOT c.solicitudes_publicas THEN RAISE EXCEPTION 'Recepción pública no habilitada'; END IF;
 IF (SELECT count(*) FROM public.aja_solicitudes_web WHERE origen_publico AND creado_en>now()-interval '24 hours')>=20 THEN RAISE EXCEPTION 'Límite diario de solicitudes alcanzado'; END IF;
 INSERT INTO public.aja_solicitudes_web(token_hash,origen_publico) VALUES(p_hash,true) RETURNING id INTO v;
 RETURN v;
END;
$i$;
REVOKE ALL ON FUNCTION public.aja_solicitud_publica_invitar(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_solicitud_publica_invitar(text) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_portal_reservar(p_hash text,p_medio text,p_finalidad text,p_cobro bigint,p_email text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $reserva$
DECLARE aid uuid; o public.aja_pedidos%ROWTYPE; s public.aja_portal_config%ROWTYPE; q jsonb; p public.aja_pagos%ROWTYPE; c public.aja_portal_cobros%ROWTYPE; b public.aja_breb_config%ROWTYPE; m bigint; r bigint; e text;
BEGIN
 SELECT pedido_id INTO aid FROM public.aja_accesos_pedido WHERE token_hash=p_hash AND expira_en>now() AND revocado_en IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace no disponible'; END IF;
 SELECT * INTO s FROM public.aja_portal_config WHERE id=true FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cobros desactivados'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=aid FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.aja_accesos_pedido WHERE token_hash=p_hash AND pedido_id=o.id AND expira_en>now() AND revocado_en IS NULL) THEN RAISE EXCEPTION 'Enlace no disponible'; END IF;
 IF NOT public.aja_portal_permite(o.id,p_medio) THEN RAISE EXCEPTION 'Cobros desactivados para este pedido'; END IF;
 SELECT * INTO p FROM public.aja_pagos WHERE pedido_id=o.id AND estado IN ('creado','pendiente') FOR UPDATE;
 IF FOUND THEN
  SELECT * INTO c FROM public.aja_portal_cobros WHERE pago_id=p.id;
  IF NOT FOUND OR c.medio IS DISTINCT FROM p_medio OR p.finalidad IS DISTINCT FROM p_finalidad OR p.monto_cop+p.recargo_cop IS DISTINCT FROM p_cobro THEN RAISE EXCEPTION 'Ya hay un cobro pendiente'; END IF;
  RETURN jsonb_build_object('id',p.id,'pedido_id',o.id,'medio',c.medio,'finalidad',p.finalidad,'monto_cop',p.monto_cop,'recargo_cop',p.recargo_cop,'estado',p.estado,'referencia_proveedor',p.referencia_proveedor,'checkout_url',c.checkout_url,'payer_email',c.payer_email,'creado_en',p.creado_en);
 END IF;
 q:=public.aja_portal_importe(o.id);m:=(q->>'monto_cop')::bigint;
 IF m IS NULL OR m NOT BETWEEN 1 AND 999999999 OR p_finalidad IS DISTINCT FROM q->>'finalidad' THEN RAISE EXCEPTION 'No hay un pago habilitado'; END IF;
 r:=CASE WHEN p_medio='mercadopago' THEN (m*s.recargo_bps+5000)/10000 ELSE 0 END;
 IF p_cobro IS DISTINCT FROM m+r THEN RAISE EXCEPTION 'Cambió el importe'; END IF;
 IF p_medio='mercadopago' THEN
  e:=lower(trim(p_email));IF e IS NULL OR length(e)>254 OR e!~'^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'Correo válido requerido'; END IF;
 ELSE
  SELECT * INTO b FROM public.aja_breb_config WHERE id=true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Llave Bre-B no configurada'; END IF;
 END IF;
 INSERT INTO public.aja_pagos(pedido_id,finalidad,proveedor,medio_manual,monto_cop,recargo_cop,estado)
 VALUES(o.id,p_finalidad,CASE WHEN p_medio='mercadopago' THEN 'mercado_pago' ELSE 'manual_externo' END,CASE WHEN p_medio='breb' THEN 'breb' END,m,r,'creado') RETURNING * INTO p;
 INSERT INTO public.aja_portal_cobros(pago_id,medio,payer_email,breb_llave,breb_titular,condiciones_confirmadas_en,info_comercial_snapshot) VALUES(p.id,p_medio,e,b.llave,b.titular,now(),s.info_comercial) RETURNING * INTO c;
 RETURN jsonb_build_object('id',p.id,'pedido_id',o.id,'medio',c.medio,'finalidad',p.finalidad,'monto_cop',p.monto_cop,'recargo_cop',p.recargo_cop,'estado',p.estado,'referencia_proveedor',p.referencia_proveedor,'checkout_url',c.checkout_url,'payer_email',c.payer_email,'creado_en',p.creado_en);
END;
$reserva$;
REVOKE ALL ON FUNCTION public.aja_portal_reservar(text,text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_reservar(text,text,text,bigint,text) TO service_role;


COMMIT;
SELECT modo, habilitado, solicitudes_publicas FROM public.aja_portal_config WHERE id=true;
