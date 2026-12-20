-- Complemento de la migración 017. No activa cobros ni elimina registros al instalar.
BEGIN;
-- Ya no se concede acceso por el correo de la compra.
DROP FUNCTION IF EXISTS public.aja_cliente_pedidos(uuid);
DROP FUNCTION IF EXISTS public.aja_cliente_crear_acceso(uuid,uuid,text);

ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS archivado_en timestamptz;
CREATE TABLE IF NOT EXISTS public.aja_codigos_pedido(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pedido_id uuid NOT NULL REFERENCES public.aja_pedidos(id) ON DELETE CASCADE,
 codigo_hash text NOT NULL UNIQUE CHECK(codigo_hash ~ '^[a-f0-9]{64}$'),
 creado_en timestamptz NOT NULL DEFAULT now(),
 expira_en timestamptz NOT NULL DEFAULT now()+interval '365 days',
 revocado_en timestamptz
);
CREATE INDEX IF NOT EXISTS aja_codigo_pedido_idx ON public.aja_codigos_pedido(pedido_id);
CREATE TABLE IF NOT EXISTS public.aja_avisos_taller(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tipo text NOT NULL CHECK(tipo IN('pedido','solicitud')),
 entidad_id uuid NOT NULL,
 referencia text NOT NULL,
 creado_en timestamptz NOT NULL DEFAULT now(),
 enviado_en timestamptz,
 UNIQUE(tipo,entidad_id)
);
CREATE TABLE IF NOT EXISTS public.aja_limpieza_media(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pedido_id uuid NOT NULL,
 public_id text NOT NULL,
 delivery_type text NOT NULL CHECK(delivery_type IN ('authenticated','private')),
 creado_en timestamptz NOT NULL DEFAULT now(),
 UNIQUE(public_id,delivery_type)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['aja_codigos_pedido','aja_avisos_taller','aja_limpieza_media'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO service_role',t);
 END LOOP;
END $$;

-- Emisión por enlace ya autorizado o administradora validada. Sólo guardamos SHA-256.
CREATE OR REPLACE FUNCTION public.aja_codigo_emitir(p_pedido uuid,p_acceso_hash text,p_codigo_hash text,p_admin uuid,p_solo_primero boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pid uuid;
BEGIN
 IF p_admin IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.aja_administradores WHERE user_id=p_admin) THEN RETURN 'denegado'; END IF;
  pid:=p_pedido;
 ELSE
  SELECT pedido_id INTO pid FROM public.aja_accesos_pedido WHERE token_hash=p_acceso_hash AND revocado_en IS NULL AND expira_en>now();
 END IF;
 IF pid IS NULL THEN RETURN 'denegado'; END IF;
 PERFORM 1 FROM public.aja_pedidos WHERE id=pid AND estado<>'cancelada' FOR UPDATE;
 IF NOT FOUND THEN RETURN 'denegado'; END IF;
 IF p_admin IS NULL AND NOT EXISTS(SELECT 1 FROM public.aja_accesos_pedido WHERE pedido_id=pid AND token_hash=p_acceso_hash AND revocado_en IS NULL AND expira_en>now()) THEN RETURN 'denegado'; END IF;
 DELETE FROM public.aja_codigos_pedido WHERE pedido_id=pid AND (expira_en<=now() OR revocado_en IS NOT NULL);
 IF p_solo_primero AND EXISTS(SELECT 1 FROM public.aja_codigos_pedido WHERE pedido_id=pid) THEN RETURN 'existe'; END IF;
 IF (SELECT count(*) FROM public.aja_codigos_pedido WHERE pedido_id=pid AND creado_en>now()-interval '1 minute')>=3 THEN RETURN 'espera'; END IF;
 IF (SELECT count(*) FROM public.aja_codigos_pedido WHERE pedido_id=pid)>=5 THEN RETURN 'limite'; END IF;
 INSERT INTO public.aja_codigos_pedido(pedido_id,codigo_hash) VALUES(pid,p_codigo_hash);
 RETURN 'creado';
END $$;
CREATE OR REPLACE FUNCTION public.aja_codigo_abrir(p_codigo_hash text,p_token_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pid uuid;
BEGIN
 SELECT pedido_id INTO pid FROM public.aja_codigos_pedido WHERE codigo_hash=p_codigo_hash AND revocado_en IS NULL AND expira_en>now();
 IF pid IS NULL THEN RETURN false; END IF;
 PERFORM 1 FROM public.aja_pedidos WHERE id=pid AND estado<>'cancelada' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.aja_codigos_pedido WHERE codigo_hash=p_codigo_hash AND pedido_id=pid AND revocado_en IS NULL AND expira_en>now()) THEN RETURN false; END IF;
 IF (SELECT count(*) FROM public.aja_accesos_pedido WHERE pedido_id=pid AND creado_en>now()-interval '1 minute')>=10 THEN RETURN false; END IF;
 INSERT INTO public.aja_accesos_pedido(pedido_id,token_hash,expira_en) VALUES(pid,p_token_hash,now()+interval '24 hours');
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.aja_codigo_revocar(p_pedido uuid,p_admin uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.aja_administradores WHERE user_id=p_admin) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 PERFORM 1 FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 DELETE FROM public.aja_codigos_pedido WHERE pedido_id=p_pedido;
END $$;
REVOKE ALL ON FUNCTION public.aja_codigo_emitir(uuid,text,text,uuid,boolean),public.aja_codigo_abrir(text,text),public.aja_codigo_revocar(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_codigo_emitir(uuid,text,text,uuid,boolean),public.aja_codigo_abrir(text,text),public.aja_codigo_revocar(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_revocar_codigo_cancelado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.estado='cancelada' AND OLD.estado IS DISTINCT FROM NEW.estado THEN
  DELETE FROM public.aja_codigos_pedido WHERE pedido_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aja_revocar_codigo_cancelado() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS aja_codigo_cancelado ON public.aja_pedidos;
CREATE TRIGGER aja_codigo_cancelado AFTER UPDATE OF estado ON public.aja_pedidos FOR EACH ROW EXECUTE FUNCTION public.aja_revocar_codigo_cancelado();

-- Nuevas compras directas y solicitudes pendientes de revisión. No reenvía históricos.
CREATE OR REPLACE FUNCTION public.aja_encolar_aviso_pedido()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.origen='web' THEN
  INSERT INTO public.aja_avisos_taller(tipo,entidad_id,referencia) VALUES('pedido',NEW.id,NEW.referencia) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.aja_encolar_aviso_solicitud()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.estado='registrada' AND OLD.estado IS DISTINCT FROM NEW.estado THEN
  DELETE FROM public.aja_avisos_taller WHERE tipo='solicitud' AND entidad_id=NEW.id AND enviado_en IS NULL;
 ELSIF NEW.estado='recibida' AND OLD.estado IS DISTINCT FROM NEW.estado THEN
  INSERT INTO public.aja_avisos_taller(tipo,entidad_id,referencia) VALUES('solicitud',NEW.id,NEW.referencia) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aja_encolar_aviso_pedido(),public.aja_encolar_aviso_solicitud() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS aja_aviso_pedido ON public.aja_pedidos;
CREATE TRIGGER aja_aviso_pedido AFTER INSERT ON public.aja_pedidos FOR EACH ROW EXECUTE FUNCTION public.aja_encolar_aviso_pedido();
DROP TRIGGER IF EXISTS aja_aviso_solicitud ON public.aja_solicitudes_web;
CREATE TRIGGER aja_aviso_solicitud AFTER UPDATE OF estado ON public.aja_solicitudes_web FOR EACH ROW EXECUTE FUNCTION public.aja_encolar_aviso_solicitud();

-- Archivo reversible, sólo cuando no hay operación en curso.
CREATE OR REPLACE FUNCTION public.aja_admin_archivar(p_pedido uuid,p_archivar boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
 IF p_archivar AND (o.estado NOT IN ('entregada','cancelada') OR EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=o.id AND estado IN ('creado','pendiente','en_disputa'))) THEN
  RAISE EXCEPTION 'Sólo se archivan pedidos entregados o cancelados, sin cobros pendientes';
 END IF;
 UPDATE public.aja_pedidos SET archivado_en=CASE WHEN p_archivar THEN now() ELSE NULL END WHERE id=o.id;
 INSERT INTO public.aja_historial(pedido_id,accion,autor_id) VALUES(o.id,CASE WHEN p_archivar THEN 'pedido_archivado' ELSE 'pedido_restaurado' END,auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.aja_admin_archivar(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_archivar(uuid,boolean) TO authenticated;

-- Eliminación atómica solo para pruebas sin ningún registro de cobro real.
-- Los identificadores de Cloudinary quedan en una cola reintentable hasta borrar.
CREATE OR REPLACE FUNCTION public.aja_admin_purgar_prueba(p_pedido uuid,p_referencia text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos; n integer;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 SELECT * INTO o FROM public.aja_pedidos WHERE id=p_pedido FOR UPDATE;
 IF NOT FOUND OR o.referencia IS DISTINCT FROM p_referencia THEN RAISE EXCEPTION 'Confirma la referencia exacta'; END IF;
 IF o.estado NOT IN ('por_confirmar','cancelada') OR EXISTS(SELECT 1 FROM public.aja_pagos WHERE pedido_id=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_pilotos WHERE pedido_id=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_activaciones WHERE pedido_piloto=o.id)
 OR EXISTS(SELECT 1 FROM public.aja_portal_config WHERE pedido_piloto=o.id) THEN
  RAISE EXCEPTION 'No se elimina: tiene cobros reales, actividad de producción o evidencia de piloto. Cancela o archiva cuando corresponda.';
 END IF;
 -- Simulaciones con fotos propias deben conservarse hasta descartarlas por su vía segura.
 IF EXISTS(SELECT 1 FROM public.aja_mp_sesiones_prueba WHERE pedido_id=o.id AND expira_en>now())
 OR EXISTS(SELECT 1 FROM public.aja_breb_sesiones_prueba WHERE pedido_id=o.id AND expira_en>now()) THEN
  RAISE EXCEPTION 'Este pedido tiene sesiones de prueba activas. Espera a que venzan (24 horas) o archívalo.';
 END IF;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,cloudinary_public_id,cloudinary_delivery_type FROM public.aja_media WHERE pedido_id=o.id ON CONFLICT DO NOTHING;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,f.cloudinary_public_id,'authenticated' FROM public.aja_solicitudes_web_fotos f JOIN public.aja_solicitudes_web s ON s.id=f.solicitud_id WHERE s.pedido_id=o.id AND f.estado='lista' ON CONFLICT DO NOTHING;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,i.cloudinary_public_id,'authenticated' FROM public.aja_mp_intentos_prueba i JOIN public.aja_mp_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id AND i.cloudinary_public_id IS NOT NULL ON CONFLICT DO NOTHING;
 INSERT INTO public.aja_limpieza_media(pedido_id,public_id,delivery_type)
 SELECT o.id,i.cloudinary_public_id,'authenticated' FROM public.aja_breb_comprobantes_prueba i JOIN public.aja_breb_sesiones_prueba s ON s.id=i.sesion_id WHERE s.pedido_id=o.id AND i.cloudinary_public_id IS NOT NULL ON CONFLICT DO NOTHING;
 DELETE FROM public.aja_sync_sheets WHERE (entidad='pedido' AND entidad_id=o.id) OR (entidad='historial' AND entidad_id IN(SELECT id FROM public.aja_historial WHERE pedido_id=o.id));
 DELETE FROM public.aja_avisos_taller WHERE (tipo='pedido' AND entidad_id=o.id) OR (tipo='solicitud' AND entidad_id IN(SELECT id FROM public.aja_solicitudes_web WHERE pedido_id=o.id));
 DELETE FROM public.aja_solicitudes_web_fotos WHERE solicitud_id IN(SELECT id FROM public.aja_solicitudes_web WHERE pedido_id=o.id);
 DELETE FROM public.aja_solicitudes_web WHERE pedido_id=o.id;
 DELETE FROM public.aja_accesos_pedido WHERE pedido_id=o.id;
 DELETE FROM public.aja_media WHERE pedido_id=o.id;
 DELETE FROM public.aja_accesorios WHERE producto_id IN(SELECT id FROM public.aja_productos WHERE pedido_id=o.id);
 DELETE FROM public.aja_productos WHERE pedido_id=o.id;
 DELETE FROM public.aja_historial WHERE pedido_id=o.id;
 DELETE FROM public.aja_pedidos WHERE id=o.id;
 -- No borrar el cliente: puede tener otros pedidos o registro en Sheets.
 SELECT count(*) INTO n FROM public.aja_limpieza_media WHERE pedido_id=o.id;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.aja_admin_purgar_prueba(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_purgar_prueba(uuid,text) TO authenticated;
COMMIT;
