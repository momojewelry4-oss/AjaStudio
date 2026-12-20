-- AJÁ STUDIO · recepción privada de encargos, sin cobro.
-- La aprobación explícita de la administradora registra el pedido real pendiente de pago.
-- No convierte simulaciones ni toca datos anteriores.
BEGIN;
CREATE TABLE IF NOT EXISTS public.aja_solicitudes_web (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 referencia text NOT NULL UNIQUE DEFAULT ('SOL-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 creado_por uuid NOT NULL REFERENCES auth.users(id),
 creado_en timestamptz NOT NULL DEFAULT now(),
 expira_en timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 estado text NOT NULL DEFAULT 'invitada' CHECK(estado IN ('invitada','cargando','recibida','registrada','descartando','descartada')),
 cotizacion jsonb,
 datos jsonb,
 plan_pago text CHECK(plan_pago IN ('anticipo','completo')),
 pedido_id uuid UNIQUE REFERENCES public.aja_pedidos(id),
 recibido_en timestamptz,
 consentimiento_en timestamptz,
 CHECK((estado='registrada')=(pedido_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS public.aja_solicitudes_web_fotos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 solicitud_id uuid NOT NULL REFERENCES public.aja_solicitudes_web(id),
 posicion integer NOT NULL CHECK(posicion BETWEEN 1 AND 8),
 numero integer NOT NULL CHECK(numero BETWEEN 1 AND 4),
 cloudinary_public_id text NOT NULL UNIQUE,
 estado text NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente','subiendo','lista')),
 reserva uuid,
 reserva_hasta timestamptz,
 UNIQUE(solicitud_id,posicion,numero)
);
ALTER TABLE public.aja_solicitudes_web ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aja_solicitudes_web_fotos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aja_solicitudes_web, public.aja_solicitudes_web_fotos FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.aja_solicitudes_web,public.aja_solicitudes_web_fotos TO service_role;

-- Confirma la cotización y guarda únicamente datos explícitamente previstos.
-- El mismo enlace solo puede iniciar una solicitud.
CREATE OR REPLACE FUNCTION public.aja_solicitud_web_iniciar(p_hash text,p_opciones jsonb,p_municipio text,p_area text,p_codigo text,p_esperada jsonb,p_plan text,p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $inicio$
DECLARE s public.aja_solicitudes_web%ROWTYPE; c jsonb; x jsonb; a jsonb; d jsonb; k text; pos int:=0; n int; cont int:=0; accesorios_total int:=0; f int; fecha date;
BEGIN
 SELECT * INTO s FROM public.aja_solicitudes_web WHERE token_hash=p_hash AND expira_en>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invitación vencida'; END IF;
 IF s.estado<>'invitada' THEN
  IF s.estado='cargando' AND s.datos=p_datos AND s.cotizacion=p_esperada AND s.plan_pago=p_plan THEN RETURN jsonb_build_object('iniciada',true,'referencia',s.referencia); END IF;
  RAISE EXCEPTION 'La invitación ya fue utilizada';
 END IF;
 IF p_plan IS NULL OR p_plan NOT IN ('anticipo','completo') OR jsonb_typeof(p_datos) IS DISTINCT FROM 'object' OR octet_length(p_datos::text)>20000
 OR p_datos-'nombre'-'celular'-'email'-'direccion'-'barrio'-'fecha'-'consentimiento'-'detalles'<>'{}'::jsonb OR p_datos->'consentimiento' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Datos o autorización inválidos'; END IF;
 FOREACH k IN ARRAY ARRAY['nombre','celular','email','direccion','barrio','fecha'] LOOP
  IF jsonb_typeof(p_datos->k) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Datos incompletos'; END IF;
 END LOOP;
 IF length(trim(p_datos->>'nombre')) NOT BETWEEN 2 AND 180 OR p_datos->>'celular' !~ '^[+]?[0-9 ()-]{7,25}$'
 OR length(regexp_replace(p_datos->>'celular','[^0-9]','','g')) NOT BETWEEN 7 AND 15
 OR length(p_datos->>'email')>254 OR (p_datos->>'email'<>'' AND p_datos->>'email' !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
 OR length(trim(p_datos->>'direccion')) NOT BETWEEN 5 AND 450 OR length(p_datos->>'barrio')>150 THEN RAISE EXCEPTION 'Revisa contacto y dirección'; END IF;
 IF p_datos->>'fecha'<>'' THEN
  IF p_datos->>'fecha' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Fecha inválida'; END IF;
  fecha:=(p_datos->>'fecha')::date;
  IF fecha<(now() AT TIME ZONE 'America/Bogota')::date OR fecha>(now() AT TIME ZONE 'America/Bogota')::date+730 THEN RAISE EXCEPTION 'Fecha inválida'; END IF;
 END IF;
 -- Calculador puro y común: no utiliza precios enviados por el navegador ni tablas de pagos.
 c:=public.aja_checkout_cotizar_prueba(p_opciones,p_municipio,p_area,p_codigo);
 IF c IS DISTINCT FROM p_esperada THEN RETURN jsonb_build_object('iniciada',false,'cotizacion',c); END IF;
 IF jsonb_typeof(p_datos->'detalles') IS DISTINCT FROM 'array' OR jsonb_array_length(p_datos->'detalles')<>jsonb_array_length(c->'productos') OR jsonb_array_length(c->'productos')>8 THEN RAISE EXCEPTION 'Máximo ocho referencias'; END IF;
 FOR x IN SELECT value FROM jsonb_array_elements(c->'productos') LOOP
  d:=p_datos->'detalles'->pos; pos:=pos+1;
  accesorios_total:=accesorios_total+(x->>'accesorios')::int;
  IF accesorios_total>24 OR (x->>'medida_cm')::numeric<>round((x->>'medida_cm')::numeric,2) THEN RAISE EXCEPTION 'Máximo 24 accesorios y dos decimales de medida'; END IF;
  IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR d-'descripcion'-'herraje'-'forma'-'regalo'-'para'-'mensaje'-'accesorios'-'fotos'<>'{}'::jsonb
   OR jsonb_typeof(d->'regalo') IS DISTINCT FROM 'boolean' OR jsonb_typeof(d->'fotos') IS DISTINCT FROM 'number'
   OR (d->>'fotos')!~'^[1-4]$' OR jsonb_typeof(d->'accesorios') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Detalles inválidos'; END IF;
  FOREACH k IN ARRAY ARRAY['descripcion','herraje','forma','para','mensaje'] LOOP
   IF jsonb_typeof(d->k) IS DISTINCT FROM 'string' OR length(d->>k)>(CASE WHEN k='descripcion' THEN 1500 WHEN k='mensaje' THEN 60 ELSE 120 END) THEN RAISE EXCEPTION 'Detalles inválidos'; END IF;
  END LOOP;
  IF (d->>'regalo')::boolean AND (trim(d->>'para')='' OR trim(d->>'mensaje')='') THEN RAISE EXCEPTION 'Completa el regalo'; END IF;
  IF (x->>'figura_llavero')::boolean AND (d->>'herraje' NOT IN ('Plateado','Dorado') OR d->>'forma' NOT IN ('Circular','Corazón')) THEN RAISE EXCEPTION 'Revisa la figura llavero'; END IF;
  IF jsonb_array_length(d->'accesorios')<>(x->>'accesorios')::int THEN RAISE EXCEPTION 'Accesorios incompletos'; END IF;
  FOR a IN SELECT value FROM jsonb_array_elements(d->'accesorios') LOOP
   IF jsonb_typeof(a) IS DISTINCT FROM 'object' OR a-'nombre'-'cordon'-'cinta'-'letras'-'herraje'-'forma'<>'{}'::jsonb THEN RAISE EXCEPTION 'Accesorio inválido'; END IF;
   FOREACH k IN ARRAY ARRAY['nombre','cordon','cinta','letras','herraje','forma'] LOOP
    IF jsonb_typeof(a->k) IS DISTINCT FROM 'string' OR length(a->>k)>120 OR (k IN ('nombre','cordon','cinta','letras','herraje') AND trim(a->>k)='') THEN RAISE EXCEPTION 'Completa el accesorio'; END IF;
   END LOOP;
  END LOOP;
  n:=(d->>'fotos')::int;cont:=cont+n;
  IF cont>8 THEN RAISE EXCEPTION 'Máximo ocho fotos por solicitud'; END IF;
  FOR f IN 1..n LOOP
   INSERT INTO public.aja_solicitudes_web_fotos(solicitud_id,posicion,numero,cloudinary_public_id)
   VALUES(s.id,pos,f,'aja_web_privado/'||s.id::text||'/'||gen_random_uuid()::text);
  END LOOP;
 END LOOP;
 UPDATE public.aja_solicitudes_web SET estado='cargando',cotizacion=c,datos=p_datos,plan_pago=p_plan,consentimiento_en=now() WHERE id=s.id;
 RETURN jsonb_build_object('iniciada',true,'referencia',s.referencia);
END;
$inicio$;
REVOKE ALL ON FUNCTION public.aja_solicitud_web_iniciar(text,jsonb,text,text,text,jsonb,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_solicitud_web_iniciar(text,jsonb,text,text,text,jsonb,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_solicitud_web_reservar(p_hash text,p_pos int,p_num int,p_reserva uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $reserva$
DECLARE s public.aja_solicitudes_web%ROWTYPE; f public.aja_solicitudes_web_fotos%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.aja_solicitudes_web WHERE token_hash=p_hash AND expira_en>now() FOR UPDATE;
 IF NOT FOUND OR s.estado<>'cargando' THEN RAISE EXCEPTION 'Solicitud no disponible'; END IF;
 SELECT * INTO f FROM public.aja_solicitudes_web_fotos WHERE solicitud_id=s.id AND posicion=p_pos AND numero=p_num FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Foto no prevista'; END IF;
 IF f.estado='lista' THEN RETURN jsonb_build_object('lista',true); END IF;
 IF f.estado='subiendo' AND f.reserva_hasta>now() THEN RAISE EXCEPTION 'Foto en carga, intenta más tarde'; END IF;
 UPDATE public.aja_solicitudes_web_fotos SET estado='subiendo',reserva=p_reserva,reserva_hasta=now()+interval '5 minutes' WHERE id=f.id;
 RETURN jsonb_build_object('lista',false,'id',f.id,'public_id',f.cloudinary_public_id);
END;
$reserva$;
REVOKE ALL ON FUNCTION public.aja_solicitud_web_reservar(text,int,int,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_solicitud_web_reservar(text,int,int,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_solicitud_web_foto_resultado(p_id uuid,p_reserva uuid,p_ok boolean)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $resultado$
DECLARE sid uuid; s public.aja_solicitudes_web%ROWTYPE;
BEGIN
 SELECT solicitud_id INTO sid FROM public.aja_solicitudes_web_fotos WHERE id=p_id;
 SELECT * INTO s FROM public.aja_solicitudes_web WHERE id=sid FOR UPDATE;
 IF NOT FOUND OR s.estado<>'cargando' THEN RETURN false; END IF;
 UPDATE public.aja_solicitudes_web_fotos SET estado=CASE WHEN p_ok THEN 'lista' ELSE 'pendiente' END,reserva=NULL,reserva_hasta=NULL WHERE id=p_id AND reserva=p_reserva AND estado='subiendo';
 RETURN FOUND;
END;
$resultado$;
REVOKE ALL ON FUNCTION public.aja_solicitud_web_foto_resultado(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_solicitud_web_foto_resultado(uuid,uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_solicitud_web_finalizar(p_hash text)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $finalizar$
DECLARE s public.aja_solicitudes_web%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.aja_solicitudes_web WHERE token_hash=p_hash AND expira_en>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invitación vencida'; END IF;
 IF s.estado IN ('recibida','registrada') THEN RETURN s.referencia; END IF;
 IF s.estado<>'cargando' OR NOT EXISTS(SELECT 1 FROM public.aja_solicitudes_web_fotos WHERE solicitud_id=s.id)
 OR EXISTS(SELECT 1 FROM public.aja_solicitudes_web_fotos WHERE solicitud_id=s.id AND estado<>'lista') THEN RAISE EXCEPTION 'Faltan fotos'; END IF;
 UPDATE public.aja_solicitudes_web SET estado='recibida',recibido_en=now() WHERE id=s.id;
 RETURN s.referencia;
END;
$finalizar$;
REVOKE ALL ON FUNCTION public.aja_solicitud_web_finalizar(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_solicitud_web_finalizar(text) TO service_role;

-- Esta acción ADMINISTRATIVA exclusivamente registra un nuevo pedido sin dinero recibido.
-- Nunca modifica clientes existentes: un contacto se reutiliza solo si coincide de forma única.
CREATE OR REPLACE FUNCTION public.aja_admin_solicitud_web_registrar(p_id uuid,p_confirmar boolean,p_responsable text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $registrar$
DECLARE s public.aja_solicitudes_web%ROWTYPE; c jsonb; d jsonb; x jsonb; a jsonb; p uuid; cli uuid; coinc int; pr uuid; pos int:=0; ref text; n int; pf bigint; pm bigint; pa bigint; 
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_confirmar IS DISTINCT FROM true OR (p_responsable IS NOT NULL AND p_responsable NOT IN ('sergio','alejandra')) THEN RAISE EXCEPTION 'Confirma el registro'; END IF;
 SELECT * INTO s FROM public.aja_solicitudes_web WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solicitud no encontrada'; END IF;
 IF s.estado='registrada' THEN SELECT referencia INTO ref FROM public.aja_pedidos WHERE id=s.pedido_id; RETURN jsonb_build_object('id',s.pedido_id,'referencia',ref); END IF;
 IF s.estado<>'recibida' THEN RAISE EXCEPTION 'La solicitud no está completa'; END IF;
 c:=s.cotizacion; d:=s.datos;
 PERFORM pg_advisory_xact_lock(hashtextextended('solicitud-web-contacto:'||trim(d->>'celular'),0));
 SELECT count(*) INTO coinc FROM public.aja_clientes WHERE celular=trim(d->>'celular') AND lower(coalesce(email,''))=lower(trim(d->>'email')) AND lower(trim(nombre))=lower(trim(d->>'nombre'));
 IF coinc=1 THEN SELECT id INTO cli FROM public.aja_clientes WHERE celular=trim(d->>'celular') AND lower(coalesce(email,''))=lower(trim(d->>'email')) AND lower(trim(nombre))=lower(trim(d->>'nombre'));
 ELSE INSERT INTO public.aja_clientes(nombre,celular,email) VALUES(trim(d->>'nombre'),trim(d->>'celular'),nullif(lower(trim(d->>'email')),'')) RETURNING id INTO cli; END IF;
 INSERT INTO public.aja_pedidos(clave_solicitud,cliente_id,origen,estado,plan_pago,subtotal_cop,descuento_cop,costo_envio_cop,total_cop,codigo_descuento,version_precio_id,precio_snapshot,cliente_snapshot,direccion_entrega,codigo_municipio,area_entrega,zona_envio,fecha_deseada,fecha_tentativa,notas_taller,responsable)
 VALUES(s.id,cli,'web','por_confirmar',s.plan_pago,(c->>'subtotal_cop')::bigint,(c->>'descuento_cop')::bigint,(c->>'envio_cop')::bigint,(c->>'total_cop')::bigint,nullif(c->>'codigo_descuento',''),(c->>'version_precio_id')::uuid,c,jsonb_build_object('nombre',trim(d->>'nombre'),'email',nullif(lower(trim(d->>'email')),''),'celular',trim(d->>'celular')),
 jsonb_build_object('direccion',trim(d->>'direccion'),'barrio',trim(d->>'barrio'),'municipio',c->>'municipio','departamento',c->>'departamento','tipo_entrega',c->>'area'),c->>'codigo_municipio',c->>'area',(c->>'zona')::smallint,nullif(d->>'fecha','')::date,true,'Solicitud web revisada. Confirmar fecha y cobertura. Pago inicial pendiente.',p_responsable)
 RETURNING id,referencia INTO p,ref;
 FOR x IN SELECT value FROM jsonb_array_elements(c->'productos') LOOP
  d:=s.datos->'detalles'->pos; pos:=pos+1; n:=(x->>'cantidad')::int; pf:=(x->>'precio_figura_cop')::bigint; pm:=(x->>'precio_mascota_cop')::bigint; pa:=(x->>'precio_accesorios_cop')::bigint;
  INSERT INTO public.aja_productos(pedido_id,posicion,linea,estilo,medida_cm,cantidad,precio_figura_cop,precio_mascotica_cop,base,sellado,figura_llavero,herraje_figura,forma_figura,descripcion,es_regalo,regalo_para,regalo_mensaje,detalles)
  VALUES(p,pos,x->>'tipo',x->>'subcategoria',(x->>'medida_cm')::numeric,n,CASE WHEN pf%n=0 THEN pf/n ELSE NULL END,pm/n,(x->>'base')::boolean,x->>'sellado',(x->>'figura_llavero')::boolean,nullif(d->>'herraje',''),nullif(d->>'forma',''),d->>'descripcion',(d->>'regalo')::boolean,nullif(d->>'para',''),nullif(d->>'mensaje',''),jsonb_build_object('precio_figura_linea_cop',pf,'precio_mascota_linea_cop',pm,'precio_accesorios_linea_cop',pa)) RETURNING id INTO pr;
  FOR a IN SELECT value FROM jsonb_array_elements(d->'accesorios') LOOP
   INSERT INTO public.aja_accesorios(producto_id,nombre,cordon,cinta,letras,herraje,forma,cantidad,precio_unitario_cop)
   VALUES(pr,a->>'nombre',a->>'cordon',a->>'cinta',a->>'letras',a->>'herraje',nullif(a->>'forma',''),1,pa/(x->>'accesorios')::int);
  END LOOP;
  INSERT INTO public.aja_media(pedido_id,producto_id,categoria,etapa,cloudinary_public_id,cloudinary_resource_type,cloudinary_delivery_type)
  SELECT p,pr,'referencia','por_confirmar',cloudinary_public_id,'image','authenticated' FROM public.aja_solicitudes_web_fotos WHERE solicitud_id=s.id AND posicion=pos AND estado='lista';
 END LOOP;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(p,'solicitud_web_registrada',jsonb_build_object('solicitud',s.referencia,'total_cop',(c->>'total_cop')::bigint,'pago_inicial','pendiente'),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p),('cliente',cli) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 UPDATE public.aja_solicitudes_web SET estado='registrada',pedido_id=p,datos=NULL,cotizacion=NULL WHERE id=s.id;
 RETURN jsonb_build_object('id',p,'referencia',ref);
END;
$registrar$;
REVOKE ALL ON FUNCTION public.aja_admin_solicitud_web_registrar(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_solicitud_web_registrar(uuid,boolean,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.aja_admin_solicitudes_web_listar()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $listar$
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(row_to_json(q) ORDER BY q.creado_en DESC) FROM (
 SELECT s.id,s.referencia,s.estado,s.creado_en,s.expira_en,s.recibido_en,s.cotizacion,s.datos,s.plan_pago,p.referencia referencia_pedido,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'posicion',f.posicion,'numero',f.numero,'estado',f.estado) ORDER BY f.posicion,f.numero) FROM public.aja_solicitudes_web_fotos f WHERE f.solicitud_id=s.id),'[]'::jsonb) fotos
 FROM public.aja_solicitudes_web s LEFT JOIN public.aja_pedidos p ON p.id=s.pedido_id WHERE s.estado<>'descartada' ORDER BY (s.estado IN ('recibida','cargando','descartando')) DESC,s.creado_en DESC LIMIT 40) q),'[]'::jsonb);
END;
$listar$;
REVOKE ALL ON FUNCTION public.aja_admin_solicitudes_web_listar() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_solicitudes_web_listar() TO authenticated;

-- Bloquear nuevas subidas y aprobación antes de limpiar las imágenes de una solicitud descartada.
CREATE OR REPLACE FUNCTION public.aja_solicitud_web_descartar(p_id uuid,p_final boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $descartar$
DECLARE s public.aja_solicitudes_web%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.aja_solicitudes_web WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR s.estado='registrada' THEN RAISE EXCEPTION 'No se puede descartar un pedido registrado'; END IF;
 IF s.estado='descartada' THEN RETURN '[]'::jsonb; END IF;
 IF p_final THEN
  IF s.estado<>'descartando' THEN RAISE EXCEPTION 'Limpieza no iniciada'; END IF;
  DELETE FROM public.aja_solicitudes_web_fotos WHERE solicitud_id=s.id;
  UPDATE public.aja_solicitudes_web SET estado='descartada',datos=NULL,cotizacion=NULL,plan_pago=NULL WHERE id=s.id;
  RETURN '[]'::jsonb;
 END IF;
 IF EXISTS(SELECT 1 FROM public.aja_solicitudes_web_fotos WHERE solicitud_id=s.id AND estado='subiendo' AND reserva_hasta>now()) THEN RAISE EXCEPTION 'Espera a que terminen las cargas'; END IF;
 UPDATE public.aja_solicitudes_web SET estado='descartando',datos=NULL,cotizacion=NULL,plan_pago=NULL WHERE id=s.id;
 RETURN coalesce((SELECT jsonb_agg(cloudinary_public_id) FROM public.aja_solicitudes_web_fotos WHERE solicitud_id=s.id),'[]'::jsonb);
END;
$descartar$;
REVOKE ALL ON FUNCTION public.aja_solicitud_web_descartar(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_solicitud_web_descartar(uuid,boolean) TO service_role;
COMMIT;
SELECT 'Solicitudes web privadas instaladas. No se crearon pedidos ni pagos reales.' AS resultado;
