-- Preferencia artística por referencia, sin cambiar tarifa ni tipo de figura.
-- Se conserva en detalles para aprovechar el respaldo existente en Google Sheets.
BEGIN;
CREATE OR REPLACE FUNCTION public.aja_estilos_pedido(p_acceso_hash text,p_producto uuid DEFAULT NULL,p_estilo text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.aja_pedidos%ROWTYPE; abonado bigint; editable boolean; anterior text;
BEGIN
 IF p_acceso_hash IS NULL OR p_acceso_hash !~ '^[a-f0-9]{64}$' THEN
  RETURN jsonb_build_object('estado','sin_acceso');
 END IF;
 SELECT p.* INTO o FROM public.aja_pedidos p
 JOIN public.aja_accesos_pedido a ON a.pedido_id=p.id
 WHERE a.token_hash=p_acceso_hash AND a.revocado_en IS NULL AND a.expira_en>now()
 FOR UPDATE OF p;
 IF NOT FOUND THEN RETURN jsonb_build_object('estado','sin_acceso'); END IF;
 -- Vuelve a comprobar la autorización tras adquirir el bloqueo del pedido.
 IF NOT EXISTS(SELECT 1 FROM public.aja_accesos_pedido WHERE pedido_id=o.id AND token_hash=p_acceso_hash AND revocado_en IS NULL AND expira_en>clock_timestamp()) THEN
  RETURN jsonb_build_object('estado','sin_acceso');
 END IF;
 IF o.estado='cancelada' OR NOT EXISTS(SELECT 1 FROM public.aja_productos WHERE pedido_id=o.id AND linea IN ('personas','personalizada')) THEN
  RETURN jsonb_build_object('estado','no_aplica');
 END IF;
 SELECT pagado_cop INTO abonado FROM public.aja_saldos WHERE pedido_id=o.id;
 IF o.total_cop IS NULL OR o.total_cop<=0 OR o.por_cotizar OR COALESCE(abonado,0)<(CASE WHEN o.plan_pago='completo' THEN o.total_cop ELSE (o.total_cop+1)/2 END) THEN
  RETURN jsonb_build_object('estado','pendiente_pago');
 END IF;
 editable:=o.archivado_en IS NULL AND o.estado IN ('por_confirmar','por_imprimir');
 IF p_producto IS NOT NULL OR p_estilo IS NOT NULL THEN
  IF NOT editable THEN RETURN jsonb_build_object('estado','bloqueado'); END IF;
  IF p_producto IS NULL OR p_estilo IS NULL OR p_estilo NOT IN ('cumbia','lulo','cocoa') THEN RETURN jsonb_build_object('estado','invalido'); END IF;
  SELECT detalles->>'estilo_artistico' INTO anterior FROM public.aja_productos
  WHERE id=p_producto AND pedido_id=o.id AND linea IN ('personas','personalizada') FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('estado','invalido'); END IF;
  IF anterior IS DISTINCT FROM p_estilo THEN
   UPDATE public.aja_productos SET detalles=jsonb_set(detalles,'{estilo_artistico}',to_jsonb(p_estilo),true) WHERE id=p_producto;
   UPDATE public.aja_pedidos SET actualizado_en=now() WHERE id=o.id;
   INSERT INTO public.aja_historial(pedido_id,accion,detalle) VALUES(o.id,'estilo_artistico_elegido',jsonb_build_object('producto_id',p_producto,'anterior',anterior,'estilo_artistico',p_estilo));
   INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',o.id) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
  END IF;
 END IF;
 RETURN jsonb_build_object('estado','disponible','editable',editable,'productos',COALESCE((
  SELECT jsonb_agg(jsonb_build_object('id',pr.id,'posicion',pr.posicion,'linea',pr.linea,'tipo',pr.estilo,'cantidad',pr.cantidad,'medida_cm',pr.medida_cm,'descripcion',left(pr.descripcion,200),'estilo_artistico',pr.detalles->>'estilo_artistico') ORDER BY pr.posicion)
  FROM public.aja_productos pr WHERE pr.pedido_id=o.id AND pr.linea IN ('personas','personalizada')
 ),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.aja_estilos_pedido(text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_estilos_pedido(text,uuid,text) TO service_role;
COMMIT;
SELECT 'Estilos Cumbia, Lulo y Cocoa instalados. No se modificaron los pedidos existentes.' AS resultado;
