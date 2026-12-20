-- Ajá Studio: activación explícita de cobros, sin pedido piloto obligatorio.
-- No cambia la configuración actual, pedidos, clientes, pagos ni permisos.
BEGIN;
CREATE OR REPLACE FUNCTION public.aja_portal_evidencia(p_recargo integer)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $e$
 SELECT jsonb_build_object(
 'mp',EXISTS(SELECT 1 FROM public.aja_pagos p JOIN public.aja_portal_cobros x ON x.pago_id=p.id
 WHERE x.medio='mercadopago' AND p.estado='aprobado' AND p.verificado_en IS NOT NULL AND x.webhook_en IS NOT NULL
 AND p.recargo_cop=(p.monto_cop*p_recargo+5000)/10000 AND p.monto_confirmado_cop=p.monto_cop),
 'breb',EXISTS(SELECT 1 FROM public.aja_pagos p JOIN public.aja_portal_cobros x ON x.pago_id=p.id
 WHERE x.medio='breb' AND p.estado='aprobado' AND p.verificado_por IS NOT NULL AND x.comprobante_id IS NOT NULL AND p.monto_confirmado_cop=p.monto_cop)
 );
$e$;
REVOKE ALL ON FUNCTION public.aja_portal_evidencia(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_evidencia(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_portal_configurar(p_admin uuid,p_modo text,p_pedido uuid,p_mp boolean,p_breb boolean,p_recargo integer,p_recargo_confirmado boolean,p_publica boolean,p_confirmacion text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $c$
DECLARE c public.aja_portal_config%ROWTYPE; o public.aja_pedidos%ROWTYPE;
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
   -- El comercio autoriza expresamente los cobros; el primer pago real se monitorea, no bloquea el alta.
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

COMMIT;
