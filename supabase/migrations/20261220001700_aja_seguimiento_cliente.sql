BEGIN;
ALTER TABLE public.aja_media ADD COLUMN IF NOT EXISTS visible_cliente boolean NOT NULL DEFAULT false;
ALTER TABLE public.aja_media DROP CONSTRAINT IF EXISTS aja_media_visibilidad_cliente;
ALTER TABLE public.aja_media ADD CONSTRAINT aja_media_visibilidad_cliente CHECK (NOT visible_cliente OR categoria IN ('avance','terminada'));
CREATE INDEX IF NOT EXISTS aja_pedido_email_idx ON public.aja_pedidos (lower(btrim(cliente_snapshot->>'email')));
CREATE OR REPLACE FUNCTION public.aja_admin_media_visibilidad(p_media uuid,p_visible boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.aja_media;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 UPDATE public.aja_media SET visible_cliente=p_visible WHERE id=p_media AND categoria IN ('avance','terminada') RETURNING * INTO m;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo se comparten fotos de avance o terminadas'; END IF;
 INSERT INTO public.aja_historial(pedido_id,autor_id,accion,detalle) VALUES(m.pedido_id,auth.uid(),'foto_visibilidad',jsonb_build_object('media_id',m.id,'visible_cliente',p_visible));
END $$;
REVOKE ALL ON FUNCTION public.aja_admin_media_visibilidad(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_media_visibilidad(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.aja_cliente_pedidos(p_usuario uuid)
RETURNS TABLE(id uuid,referencia text,estado text,total_cop bigint,pagado_cop bigint,saldo_cop bigint,creado_en timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p.id,p.referencia,p.estado,s.total_cop,s.pagado_cop,s.saldo_cop,p.creado_en
 FROM auth.users u
 JOIN public.aja_pedidos p ON lower(btrim(p.cliente_snapshot->>'email'))=lower(btrim(u.email))
 JOIN public.aja_saldos s ON s.pedido_id=p.id
 WHERE u.id=p_usuario AND u.email_confirmed_at IS NOT NULL AND btrim(u.email)<>'' 
 ORDER BY p.creado_en DESC LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.aja_cliente_pedidos(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_cliente_pedidos(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_cliente_crear_acceso(p_usuario uuid,p_pedido uuid,p_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM p.id FROM public.aja_pedidos p JOIN auth.users u ON lower(btrim(p.cliente_snapshot->>'email'))=lower(btrim(u.email))
 WHERE p.id=p_pedido AND u.id=p_usuario AND u.email_confirmed_at IS NOT NULL AND btrim(u.email)<>'' FOR UPDATE OF p;
 IF NOT FOUND THEN RETURN false; END IF;
 IF (SELECT count(*) FROM public.aja_accesos_pedido WHERE pedido_id=p_pedido AND creado_en>now()-interval '1 minute')>=10 THEN
   RAISE EXCEPTION 'Espera un minuto para abrir otro enlace';
 END IF;
 INSERT INTO public.aja_accesos_pedido(pedido_id,token_hash,expira_en) VALUES(p_pedido,p_hash,now()+interval '24 hours');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.aja_cliente_crear_acceso(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_cliente_crear_acceso(uuid,uuid,text) TO service_role;
COMMIT;
