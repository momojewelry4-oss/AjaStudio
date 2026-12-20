-- AJÁ STUDIO · Cobros reales, instalación en modo cerrado.
-- NO habilita cobros ni transforma simulaciones en pagos reales.
BEGIN;
CREATE TABLE IF NOT EXISTS public.aja_portal_config (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 habilitado boolean NOT NULL DEFAULT false,
 mercado_pago boolean NOT NULL DEFAULT false,
 breb boolean NOT NULL DEFAULT false,
 recargo_bps integer NOT NULL DEFAULT 500 CHECK(recargo_bps IN (0,500)),
 actualizado_en timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.aja_portal_config(id) VALUES(true) ON CONFLICT DO NOTHING;
ALTER TABLE public.aja_pagos ADD COLUMN IF NOT EXISTS recargo_cop bigint NOT NULL DEFAULT 0 CHECK(recargo_cop>=0);
CREATE TABLE IF NOT EXISTS public.aja_portal_cobros (
 pago_id uuid PRIMARY KEY REFERENCES public.aja_pagos(id),
 medio text NOT NULL CHECK(medio IN ('mercadopago','breb')),
 payer_email text,
 checkout_url text,
 breb_llave text,
 breb_titular text,
 comprobante_id uuid UNIQUE REFERENCES public.aja_media(id),
 carga_reserva uuid,
 carga_hasta timestamptz,
 observado_en timestamptz,
 proveedor_actualizado_en timestamptz,
 webhook_en timestamptz,
 CHECK((medio='mercadopago' AND payer_email IS NOT NULL AND breb_llave IS NULL AND breb_titular IS NULL AND comprobante_id IS NULL)
 OR (medio='breb' AND payer_email IS NULL AND checkout_url IS NULL AND breb_llave IS NOT NULL AND breb_titular IS NOT NULL))
);
ALTER TABLE public.aja_portal_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aja_portal_cobros ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aja_portal_config,public.aja_portal_cobros FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aja_portal_config,public.aja_portal_cobros TO service_role;

-- Enlace duradero para la solicitud web privada cuando se registra de verdad.
CREATE OR REPLACE FUNCTION public.aja_portal_acceso_solicitud()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $acceso$
BEGIN
 IF NEW.estado='registrada' AND OLD.estado IS DISTINCT FROM NEW.estado THEN
  INSERT INTO public.aja_accesos_pedido(pedido_id,token_hash,expira_en) VALUES(NEW.pedido_id,NEW.token_hash,now()+interval '180 days')
  ON CONFLICT(token_hash) DO NOTHING;
 END IF;
 RETURN NEW;
END;
$acceso$;
REVOKE ALL ON FUNCTION public.aja_portal_acceso_solicitud() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS aja_solicitud_acceso_pago ON public.aja_solicitudes_web;
CREATE TRIGGER aja_solicitud_acceso_pago AFTER UPDATE OF estado ON public.aja_solicitudes_web FOR EACH ROW EXECUTE FUNCTION public.aja_portal_acceso_solicitud();

-- Cálculo único a partir de la contabilidad REAL; no se consulta ninguna tabla de prueba.
CREATE OR REPLACE FUNCTION public.aja_portal_importe(p_pedido uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $importe$
DECLARE o public.aja_pedidos%ROWTYPE; v bigint; m bigint; f text; reason text;
BEGIN
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
 SELECT pagado_cop INTO v FROM public.aja_saldos WHERE pedido_id=o.id;
 v:=coalesce(v,0);m:=0;
 IF o.por_cotizar OR o.total_cop IS NULL THEN reason:='Precio por confirmar';
 ELSIF o.estado='cancelada' THEN reason:='Pedido cancelado';
 ELSIF EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=o.id AND estado='en_disputa') THEN reason:='Existe un pago en revisión. Contacta al taller.';
 ELSIF EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=o.id AND estado='reembolsado') THEN reason:='Existe un reembolso. Contacta al taller.';
 ELSIF v>=o.total_cop THEN reason:='Pagado';
 ELSIF o.estado IN ('enviada','entregada') THEN reason:='El taller debe conciliar el saldo';
 ELSIF o.plan_pago='completo' THEN m:=o.total_cop-v;f:='completo';
 ELSIF v<(o.total_cop+1)/2 THEN m:=(o.total_cop+1)/2-v;f:='anticipo';
 ELSIF o.saldo_habilitado AND o.estado IN ('embalaje','esperando_pago') THEN m:=o.total_cop-v;f:='saldo';
 ELSE reason:='El saldo se habilitará cuando tu figura esté lista';
 END IF;
 RETURN jsonb_build_object('referencia',o.referencia,'estado',o.estado,'plan_pago',o.plan_pago,'total_cop',o.total_cop,'pagado_cop',v,'saldo_cop',CASE WHEN o.total_cop IS NULL THEN NULL ELSE greatest(0,o.total_cop-v) END,'monto_cop',m,'finalidad',f,'motivo',reason);
END;
$importe$;
REVOKE ALL ON FUNCTION public.aja_portal_importe(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_importe(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_portal_reservar(p_hash text,p_medio text,p_finalidad text,p_cobro bigint,p_email text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $reserva$
DECLARE aid uuid; o public.aja_pedidos%ROWTYPE; s public.aja_portal_config%ROWTYPE; q jsonb; p public.aja_pagos%ROWTYPE; c public.aja_portal_cobros%ROWTYPE; b public.aja_breb_config%ROWTYPE; m bigint; r bigint; e text;
BEGIN
 SELECT pedido_id INTO aid FROM public.aja_accesos_pedido WHERE token_hash=p_hash AND expira_en>now() AND revocado_en IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace no disponible'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=aid FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.aja_accesos_pedido WHERE token_hash=p_hash AND pedido_id=o.id AND expira_en>now() AND revocado_en IS NULL) THEN RAISE EXCEPTION 'Enlace no disponible'; END IF;
 SELECT * INTO s FROM public.aja_portal_config WHERE id=true;
 IF NOT FOUND OR NOT s.habilitado OR p_medio IS NULL OR p_medio NOT IN ('mercadopago','breb') OR (p_medio='mercadopago' AND NOT s.mercado_pago) OR (p_medio='breb' AND NOT s.breb) THEN RAISE EXCEPTION 'Cobros desactivados'; END IF;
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
 INSERT INTO public.aja_portal_cobros(pago_id,medio,payer_email,breb_llave,breb_titular) VALUES(p.id,p_medio,e,b.llave,b.titular) RETURNING * INTO c;
 RETURN jsonb_build_object('id',p.id,'pedido_id',o.id,'medio',c.medio,'finalidad',p.finalidad,'monto_cop',p.monto_cop,'recargo_cop',p.recargo_cop,'estado',p.estado,'referencia_proveedor',p.referencia_proveedor,'checkout_url',c.checkout_url,'payer_email',c.payer_email,'creado_en',p.creado_en);
END;
$reserva$;
REVOKE ALL ON FUNCTION public.aja_portal_reservar(text,text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_reservar(text,text,text,bigint,text) TO service_role;

-- Registrar cada transición contable y preparar el archivo histórico.
CREATE OR REPLACE FUNCTION public.aja_portal_registrar_cambio(p_id uuid,p_anterior text,p_autor uuid)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $cambio$
DECLARE p public.aja_pagos%ROWTYPE; o public.aja_pedidos%ROWTYPE; v bigint;
BEGIN
 SELECT * INTO p FROM public.aja_pagos WHERE id=p_id;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p.pedido_id;
 IF p.estado IS DISTINCT FROM p_anterior THEN
  INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(o.id,'pago_portal_actualizado',jsonb_build_object('pago_id',p.id,'desde',p_anterior,'estado',p.estado,'proveedor',p.proveedor,'monto_pedido_cop',p.monto_cop,'recargo_cop',p.recargo_cop,'importe_bruto_cop',p.monto_cop+p.recargo_cop,'referencia',p.referencia_proveedor),p_autor);
  INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',o.id),('pago',p.id) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=clock_timestamp();
  SELECT pagado_cop INTO v FROM public.aja_saldos WHERE pedido_id=o.id;
  IF o.estado='esperando_pago' AND p.estado='aprobado' AND v>=o.total_cop THEN
   UPDATE public.aja_pedidos SET estado='embalaje',saldo_habilitado=false,actualizado_en=now() WHERE id=o.id;
   INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(o.id,'saldo_confirmado_listo_envio',jsonb_build_object('desde','esperando_pago','hacia','embalaje'),p_autor);
  END IF;
 END IF;
END;
$cambio$;
REVOKE ALL ON FUNCTION public.aja_portal_registrar_cambio(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_registrar_cambio(uuid,text,uuid) TO service_role;

-- Solo el backend puede confirmar el resultado consultado en la API del proveedor.
CREATE OR REPLACE FUNCTION public.aja_portal_mp_resultado(p_id uuid,p_order text,p_estado text,p_observado timestamptz,p_stamp timestamptz,p_checkout text,p_webhook boolean)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $resultado$
DECLARE p public.aja_pagos%ROWTYPE; c public.aja_portal_cobros%ROWTYPE; aid uuid; old text; n text;
BEGIN
 IF p_order IS NULL OR p_order!~'^[-_A-Za-z0-9]{1,128}$' OR p_estado IS NULL OR p_estado NOT IN ('pendiente','aprobado','rechazado','cancelado','expirado','reembolsado','en_disputa') OR p_observado IS NULL OR p_webhook IS NULL THEN RAISE EXCEPTION 'Resultado inválido'; END IF;
 SELECT pedido_id INTO aid FROM public.aja_pagos WHERE id=p_id;
 PERFORM 1 FROM public.aja_pedidos WHERE id=aid FOR UPDATE;
 SELECT * INTO p FROM public.aja_pagos WHERE id=p_id FOR UPDATE;
 SELECT * INTO c FROM public.aja_portal_cobros WHERE pago_id=p_id AND medio='mercadopago' FOR UPDATE;
 IF NOT FOUND OR p.proveedor<>'mercado_pago' OR (p.referencia_proveedor IS NOT NULL AND p.referencia_proveedor IS DISTINCT FROM p_order) THEN RAISE EXCEPTION 'La orden no coincide'; END IF;
 -- Un webhook anticipado puede guardar primero el ID; la respuesta de creación
 -- posterior únicamente completa la URL, no revierte el resultado.
 IF p.referencia_proveedor IS NULL THEN UPDATE public.aja_pagos SET referencia_proveedor=p_order WHERE id=p.id; END IF;
 IF p_checkout IS NOT NULL AND c.checkout_url IS NULL THEN UPDATE public.aja_portal_cobros SET checkout_url=p_checkout WHERE pago_id=p_id; END IF;
 IF (c.proveedor_actualizado_en IS NOT NULL AND (p_stamp IS NULL OR p_stamp<c.proveedor_actualizado_en OR (p_stamp=c.proveedor_actualizado_en AND p_observado<c.observado_en)))
 OR (c.proveedor_actualizado_en IS NULL AND p_observado<c.observado_en) THEN RETURN; END IF;
 old:=p.estado;n:=p_estado;
 -- Nunca retirar un aprobado por una respuesta intermedia.
 IF old='aprobado' AND n IN ('pendiente','rechazado','cancelado','expirado') THEN
  n:=CASE WHEN p_stamp IS NOT NULL AND c.proveedor_actualizado_en IS NOT NULL AND p_stamp>c.proveedor_actualizado_en THEN 'en_disputa' ELSE old END;
 END IF;
 IF old IN ('reembolsado','en_disputa') AND n<>'reembolsado' THEN n:='en_disputa'; END IF;
 -- Una aprobación tardía después de cerrar un cobro exige revisión manual
 -- si otro intento podría haberse iniciado: no sumar dos veces.
 IF old IN ('rechazado','cancelado','expirado') AND n='aprobado' THEN n:='en_disputa'; END IF;
 IF old IN ('rechazado','cancelado','expirado') AND n='pendiente' THEN n:=old; END IF;
 IF n='aprobado' AND old<>'aprobado' AND (SELECT coalesce(sum(CASE WHEN x.estado='aprobado' THEN x.monto_confirmado_cop-x.monto_reembolsado_cop ELSE 0 END),0) FROM public.aja_pagos x WHERE x.pedido_id=aid AND x.id<>p.id)+p.monto_cop>(SELECT total_cop FROM public.aja_pedidos WHERE id=aid) THEN n:='en_disputa'; END IF;
 UPDATE public.aja_pagos SET estado=n,referencia_proveedor=p_order,
 monto_confirmado_cop=CASE WHEN n IN ('aprobado','reembolsado') THEN monto_cop ELSE monto_confirmado_cop END,
 monto_reembolsado_cop=CASE WHEN n='reembolsado' THEN monto_cop ELSE monto_reembolsado_cop END,
 verificado_en=CASE WHEN n IN ('aprobado','reembolsado') THEN coalesce(verificado_en,now()) ELSE verificado_en END,
 actualizado_en=now() WHERE id=p.id;
 UPDATE public.aja_portal_cobros SET observado_en=p_observado,proveedor_actualizado_en=coalesce(p_stamp,proveedor_actualizado_en),webhook_en=CASE WHEN p_webhook THEN now() ELSE webhook_en END WHERE pago_id=p.id;
 PERFORM public.aja_portal_registrar_cambio(p.id,old,NULL);
END;
$resultado$;
REVOKE ALL ON FUNCTION public.aja_portal_mp_resultado(uuid,text,text,timestamptz,timestamptz,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_mp_resultado(uuid,text,text,timestamptz,timestamptz,text,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_portal_breb_carga(p_hash text,p_pago uuid,p_reserva uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $carga$
DECLARE aid uuid; p public.aja_pagos%ROWTYPE; c public.aja_portal_cobros%ROWTYPE;
BEGIN
 SELECT pedido_id INTO aid FROM public.aja_accesos_pedido WHERE token_hash=p_hash AND expira_en>now() AND revocado_en IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace inválido'; END IF;
 PERFORM 1 FROM public.aja_pedidos WHERE id=aid FOR UPDATE;
 SELECT * INTO p FROM public.aja_pagos WHERE id=p_pago AND pedido_id=aid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pago inválido'; END IF;
 SELECT * INTO c FROM public.aja_portal_cobros WHERE pago_id=p_pago AND medio='breb' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pago inválido'; END IF;
 IF p.estado='pendiente' AND c.comprobante_id IS NOT NULL THEN RETURN jsonb_build_object('lista',true); END IF;
 IF p.estado<>'creado' OR (c.carga_hasta IS NOT NULL AND c.carga_hasta>now()) THEN RAISE EXCEPTION 'Carga no disponible'; END IF;
 UPDATE public.aja_portal_cobros SET carga_reserva=p_reserva,carga_hasta=now()+interval '5 minutes' WHERE pago_id=p_pago;
 RETURN jsonb_build_object('lista',false,'public_id','aja_pagos_reales/'||p_pago::text);
END;
$carga$;
REVOKE ALL ON FUNCTION public.aja_portal_breb_carga(text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_breb_carga(text,uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_portal_breb_foto(p_pago uuid,p_reserva uuid,p_ok boolean)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $foto$
DECLARE aid uuid; p public.aja_pagos%ROWTYPE; c public.aja_portal_cobros%ROWTYPE; mid uuid;
BEGIN
 SELECT pedido_id INTO aid FROM public.aja_pagos WHERE id=p_pago;
 PERFORM 1 FROM public.aja_pedidos WHERE id=aid FOR UPDATE;
 SELECT * INTO p FROM public.aja_pagos WHERE id=p_pago FOR UPDATE;
 SELECT * INTO c FROM public.aja_portal_cobros WHERE pago_id=p_pago AND medio='breb' AND carga_reserva=p_reserva FOR UPDATE;
 IF NOT FOUND OR p.estado<>'creado' THEN RETURN false; END IF;
 IF p_ok THEN
  INSERT INTO public.aja_media(pedido_id,pago_id,categoria,cloudinary_public_id,cloudinary_delivery_type,etapa)
  VALUES(aid,p_pago,'comprobante','aja_pagos_reales/'||p_pago::text,'authenticated',(SELECT estado FROM public.aja_pedidos WHERE id=aid)) RETURNING id INTO mid;
  UPDATE public.aja_pagos SET estado='pendiente',actualizado_en=now() WHERE id=p_pago;
  UPDATE public.aja_portal_cobros SET comprobante_id=mid WHERE pago_id=p_pago;
  PERFORM public.aja_portal_registrar_cambio(p_pago,'creado',NULL);
 END IF;
 UPDATE public.aja_portal_cobros SET carga_reserva=NULL,carga_hasta=NULL WHERE pago_id=p_pago;
 RETURN true;
END;
$foto$;
REVOKE ALL ON FUNCTION public.aja_portal_breb_foto(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_portal_breb_foto(uuid,uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_admin_portal_breb_revisar(p_id uuid,p_aprobar boolean,p_verificado boolean,p_referencia text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $revisar$
DECLARE aid uuid; p public.aja_pagos%ROWTYPE; c public.aja_portal_cobros%ROWTYPE; ref text; v bigint; total bigint;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_aprobar IS NULL OR p_verificado IS DISTINCT FROM true THEN RAISE EXCEPTION 'Revisa primero el movimiento bancario'; END IF;
 ref:=trim(coalesce(p_referencia,''));
 IF p_aprobar AND length(ref) NOT BETWEEN 3 AND 150 THEN RAISE EXCEPTION 'Referencia bancaria requerida'; END IF;
 SELECT pedido_id INTO aid FROM public.aja_pagos WHERE id=p_id;
 SELECT total_cop INTO total FROM public.aja_pedidos WHERE id=aid FOR UPDATE;
 SELECT * INTO p FROM public.aja_pagos WHERE id=p_id FOR UPDATE;
 SELECT * INTO c FROM public.aja_portal_cobros WHERE pago_id=p_id AND medio='breb' FOR UPDATE;
 IF NOT FOUND OR p.estado NOT IN ('creado','pendiente') OR (c.carga_hasta IS NOT NULL AND c.carga_hasta>now()) THEN RAISE EXCEPTION 'Pago no disponible'; END IF;
 IF p_aprobar AND (p.estado<>'pendiente' OR c.comprobante_id IS NULL) THEN RAISE EXCEPTION 'Falta el comprobante'; END IF;
 SELECT pagado_cop INTO v FROM public.aja_saldos WHERE pedido_id=aid;
 IF p_aprobar AND (total IS NULL OR coalesce(v,0)+p.monto_cop>total OR EXISTS(SELECT 1 FROM public.aja_pedidos WHERE id=aid AND estado='cancelada')) THEN RAISE EXCEPTION 'Conciliar importe antes de aprobar'; END IF;
 UPDATE public.aja_pagos SET estado=CASE WHEN p_aprobar THEN 'aprobado' ELSE 'rechazado' END,
 referencia_proveedor=CASE WHEN p_aprobar THEN 'breb:'||ref ELSE NULL END,
 monto_confirmado_cop=CASE WHEN p_aprobar THEN monto_cop ELSE 0 END,verificado_en=now(),verificado_por=auth.uid(),actualizado_en=now() WHERE id=p_id;
 PERFORM public.aja_portal_registrar_cambio(p_id,p.estado,auth.uid());
END;
$revisar$;
REVOKE ALL ON FUNCTION public.aja_admin_portal_breb_revisar(uuid,boolean,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_portal_breb_revisar(uuid,boolean,boolean,text) TO authenticated;

-- No enviar ni comenzar a fabricar con una incidencia de cobro sin resolver.
CREATE OR REPLACE FUNCTION public.aja_portal_guardar_etapa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $etapa$
BEGIN
 IF NEW.estado IS DISTINCT FROM OLD.estado AND NEW.estado IN ('por_imprimir','enviada') AND EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=NEW.id AND estado='en_disputa') THEN RAISE EXCEPTION 'Hay un pago en revisión; concílialo antes de avanzar'; END IF;
 RETURN NEW;
END;
$etapa$;
REVOKE ALL ON FUNCTION public.aja_portal_guardar_etapa() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS aja_portal_etapa ON public.aja_pedidos;
CREATE TRIGGER aja_portal_etapa BEFORE UPDATE OF estado ON public.aja_pedidos FOR EACH ROW EXECUTE FUNCTION public.aja_portal_guardar_etapa();
COMMIT;
SELECT 'Infraestructura real instalada. Cobros desactivados. Sin cambios en pedidos ni pagos existentes.' AS resultado;
