-- AJÁ STUDIO · 019 · Interfaz, plazos de fabricación y documento de envío.
-- No habilita cobros, no cambia precios, no borra pedidos ni clientes.
BEGIN;
CREATE OR REPLACE FUNCTION public.aja_documento_envio_valido(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $doc$
 SELECT CASE WHEN jsonb_typeof(p) IS DISTINCT FROM 'object' THEN false ELSE
 COALESCE(p-'tipo'-'numero'-'nombre'='{}'::jsonb
 AND jsonb_typeof(p->'tipo')='string' AND p->>'tipo' IN ('CC','TI','CE','PA','PPT','NIT','RC','OTRO')
 AND jsonb_typeof(p->'numero')='string' AND p->>'numero' ~ '^[A-Za-z0-9-]{3,25}$'
 AND jsonb_typeof(p->'nombre')='string' AND length(btrim(p->>'nombre')) BETWEEN 2 AND 180,false)
 END;
$doc$;
REVOKE ALL ON FUNCTION public.aja_documento_envio_valido(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aja_documento_envio_valido(jsonb) TO service_role,authenticated;
ALTER TABLE public.aja_pedidos ADD COLUMN IF NOT EXISTS documento_envio jsonb;
DO $check$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='aja_pedidos_documento_envio_valido' AND conrelid='public.aja_pedidos'::regclass) THEN
  ALTER TABLE public.aja_pedidos ADD CONSTRAINT aja_pedidos_documento_envio_valido CHECK (documento_envio IS NULL OR public.aja_documento_envio_valido(documento_envio));
 END IF;
END $check$;
CREATE OR REPLACE FUNCTION public.aja_admin_leer_documento_envio(p_pedido uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $leer$
DECLARE d jsonb;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 SELECT documento_envio INTO d FROM public.aja_pedidos WHERE id=p_pedido;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
 RETURN d;
END;
$leer$;
CREATE OR REPLACE FUNCTION public.aja_admin_guardar_documento_envio(p_pedido uuid,p_documento jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $guardar$
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_documento IS NOT NULL AND NOT public.aja_documento_envio_valido(p_documento) THEN RAISE EXCEPTION 'Documento inválido'; END IF;
 UPDATE public.aja_pedidos SET documento_envio=p_documento WHERE id=p_pedido;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
END;
$guardar$;
REVOKE ALL ON FUNCTION public.aja_admin_leer_documento_envio(uuid),public.aja_admin_guardar_documento_envio(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_leer_documento_envio(uuid),public.aja_admin_guardar_documento_envio(uuid,jsonb) TO authenticated;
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
 OR p_datos-'nombre'-'celular'-'email'-'direccion'-'barrio'-'fecha'-'consentimiento'-'detalles'-'pago_directo'-'documento_envio'<>'{}'::jsonb OR p_datos->'consentimiento' IS DISTINCT FROM 'true'::jsonb OR (p_datos ? 'pago_directo' AND jsonb_typeof(p_datos->'pago_directo') IS DISTINCT FROM 'boolean') THEN RAISE EXCEPTION 'Datos o autorización inválidos'; END IF;
 IF NOT public.aja_documento_envio_valido(p_datos->'documento_envio') THEN RAISE EXCEPTION 'Completa el documento de quien recibe'; END IF;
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

CREATE OR REPLACE FUNCTION public.aja_solicitud_registrar_interna(p_id uuid,p_responsable text,p_autor uuid,p_auto boolean,p_fecha_min date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $registrar$
DECLARE s public.aja_solicitudes_web%ROWTYPE; c jsonb; d jsonb; x jsonb; a jsonb; p uuid; cli uuid; coinc int; pr uuid; pos int:=0; ref text; n int; pf bigint; pm bigint; pa bigint; 
BEGIN
 IF p_auto IS NULL OR (p_responsable IS NOT NULL AND p_responsable NOT IN ('sergio','alejandra')) THEN RAISE EXCEPTION 'Registro inválido'; END IF;
 IF NOT p_auto AND NOT EXISTS(SELECT 1 FROM public.aja_administradores WHERE user_id=p_autor) THEN RAISE EXCEPTION 'Acceso denegado'; END IF;
 SELECT * INTO s FROM public.aja_solicitudes_web WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solicitud no encontrada'; END IF;
 IF s.estado='registrada' THEN SELECT referencia INTO ref FROM public.aja_pedidos WHERE id=s.pedido_id; RETURN jsonb_build_object('id',s.pedido_id,'referencia',ref); END IF;
 IF s.estado<>'recibida' THEN RAISE EXCEPTION 'La solicitud no está completa'; END IF;
 c:=s.cotizacion; d:=s.datos;
 PERFORM pg_advisory_xact_lock(hashtextextended('solicitud-web-contacto:'||trim(d->>'celular'),0));
 SELECT count(*) INTO coinc FROM public.aja_clientes WHERE celular=trim(d->>'celular') AND lower(coalesce(email,''))=lower(trim(d->>'email')) AND lower(trim(nombre))=lower(trim(d->>'nombre'));
 IF coinc=1 THEN SELECT id INTO cli FROM public.aja_clientes WHERE celular=trim(d->>'celular') AND lower(coalesce(email,''))=lower(trim(d->>'email')) AND lower(trim(nombre))=lower(trim(d->>'nombre'));
 ELSE INSERT INTO public.aja_clientes(nombre,celular,email) VALUES(trim(d->>'nombre'),trim(d->>'celular'),nullif(lower(trim(d->>'email')),'')) RETURNING id INTO cli; END IF;
 INSERT INTO public.aja_pedidos(clave_solicitud,cliente_id,origen,estado,plan_pago,subtotal_cop,descuento_cop,costo_envio_cop,total_cop,codigo_descuento,version_precio_id,precio_snapshot,cliente_snapshot,direccion_entrega,codigo_municipio,area_entrega,zona_envio,fecha_deseada,primera_fecha_posible,fecha_tentativa,notas_taller,responsable,documento_envio)
 VALUES(s.id,cli,'web','por_confirmar',s.plan_pago,(c->>'subtotal_cop')::bigint,(c->>'descuento_cop')::bigint,(c->>'envio_cop')::bigint,(c->>'total_cop')::bigint,nullif(c->>'codigo_descuento',''),(c->>'version_precio_id')::uuid,c,jsonb_build_object('nombre',trim(d->>'nombre'),'email',nullif(lower(trim(d->>'email')),''),'celular',trim(d->>'celular')),
 jsonb_build_object('direccion',trim(d->>'direccion'),'barrio',trim(d->>'barrio'),'municipio',c->>'municipio','departamento',c->>'departamento','tipo_entrega',c->>'area'),c->>'codigo_municipio',c->>'area',(c->>'zona')::smallint,nullif(d->>'fecha','')::date,p_fecha_min,true,CASE WHEN p_auto THEN 'Compra web directa. Pago inicial pendiente; fecha estimada desde el pago confirmado. Confirmar despacho con el cliente.' ELSE 'Solicitud web revisada. Confirmar fecha y cobertura. Pago inicial pendiente.' END,p_responsable,s.datos->'documento_envio')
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
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(p,CASE WHEN p_auto THEN 'compra_web_directa' ELSE 'solicitud_web_registrada' END,jsonb_build_object('solicitud',s.referencia,'total_cop',(c->>'total_cop')::bigint,'pago_inicial','pendiente'),p_autor);
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',p),('cliente',cli) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 UPDATE public.aja_solicitudes_web SET estado='registrada',pedido_id=p,registro_automatico=p_auto,datos=NULL,cotizacion=NULL WHERE id=s.id;
 RETURN jsonb_build_object('id',p,'referencia',ref);
END;
$registrar$;
REVOKE ALL ON FUNCTION public.aja_solicitud_registrar_interna(uuid,text,uuid,boolean,date) FROM PUBLIC,anon,authenticated;
-- Solo el dueño de las funciones envolventes puede invocar el núcleo.
REVOKE ALL ON FUNCTION public.aja_solicitud_registrar_interna(uuid,text,uuid,boolean,date) FROM service_role;

CREATE OR REPLACE FUNCTION public.aja_solicitud_fecha_directa(p_cotizacion jsonb,p_datos jsonb)
RETURNS date LANGUAGE plpgsql STABLE SET search_path='' AS $fecha$
DECLARE minimo date:=(now() AT TIME ZONE 'America/Bogota')::date; deseada date; dias int; unidades int; avance int:=0; iter int:=0;
 festivos date[]:=ARRAY[DATE '2026-12-08', DATE '2026-12-25', DATE '2027-01-01', DATE '2027-01-11', DATE '2027-03-22', DATE '2027-03-25', DATE '2027-03-26', DATE '2027-05-01', DATE '2027-05-10', DATE '2027-05-31', DATE '2027-06-07', DATE '2027-07-05', DATE '2027-07-12', DATE '2027-07-20', DATE '2027-08-07', DATE '2027-08-16', DATE '2027-10-18', DATE '2027-11-01', DATE '2027-11-15', DATE '2027-12-08', DATE '2027-12-25'];
BEGIN
 IF p_datos->'pago_directo' IS DISTINCT FROM 'true'::jsonb OR p_cotizacion->>'area' IS DISTINCT FROM 'urbana' OR (p_cotizacion->>'zona')::int=4 THEN RETURN NULL; END IF;
 SELECT max(CASE WHEN x->>'tipo'='personalizada' THEN 12 WHEN x->>'tipo'='mascotas' AND x->>'subcategoria'<>'Realistas' THEN 6 ELSE 8 END),
 sum((x->>'cantidad')::int * CASE WHEN x->>'tipo'='personas' AND x->>'subcategoria'='Parejitas' THEN 2 ELSE 1 END)
 INTO dias,unidades FROM jsonb_array_elements(p_cotizacion->'productos') x;
 IF dias IS NULL OR unidades IS NULL OR unidades NOT BETWEEN 1 AND 8 THEN RETURN NULL; END IF;
 WHILE avance<dias AND iter<500 LOOP
  minimo:=minimo+1; iter:=iter+1;
  IF extract(isodow FROM minimo)<6 AND NOT(minimo=ANY(festivos)) AND NOT EXISTS(SELECT 1 FROM public.aja_bloqueos WHERE minimo BETWEEN desde AND hasta) THEN avance:=avance+1; END IF;
 END LOOP;
 IF avance<dias OR minimo>DATE '2027-12-31' THEN RETURN NULL; END IF;
 deseada:=nullif(p_datos->>'fecha','')::date;
 IF deseada IS NOT NULL AND (deseada<minimo OR deseada>DATE '2027-12-31' OR extract(isodow FROM deseada)>=6 OR deseada=ANY(festivos) OR EXISTS(SELECT 1 FROM public.aja_bloqueos WHERE deseada BETWEEN desde AND hasta)) THEN RETURN NULL; END IF;
 RETURN minimo;
END;
$fecha$;
REVOKE ALL ON FUNCTION public.aja_solicitud_fecha_directa(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.aja_admin_crear_pedido(p_solicitud uuid,p_datos jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $crear$
DECLARE v_id uuid; v_cliente uuid; v_item jsonb; v_producto uuid; v_pos int:=0; v_n int; v_a int; v_precio bigint; v_pa bigint; v_subtotal bigint:=0; v_desc bigint; v_envio bigint; v_total bigint; v_zona smallint; v_plan text; v_nombre text; v_email text; v_cel text; v_origen text; v_pago jsonb; v_medida numeric; v_linea text; v_llavero boolean; v_municipio varchar(5); v_responsable text;
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 IF p_solicitud IS NULL OR p_datos IS NULL OR jsonb_typeof(p_datos)<>'object' OR octet_length(p_datos::text)>60000 THEN RAISE EXCEPTION 'Datos inválidos'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_solicitud::text,0));
 SELECT id INTO v_id FROM public.aja_pedidos WHERE clave_solicitud=p_solicitud;
 IF FOUND THEN RETURN v_id; END IF;
 IF p_datos ? 'documento_envio' AND NOT public.aja_documento_envio_valido(p_datos->'documento_envio') THEN RAISE EXCEPTION 'Documento de envío inválido'; END IF;
 v_nombre:=btrim(p_datos->>'nombre'); v_email:=nullif(lower(btrim(p_datos->>'email')),''); v_cel:=nullif(btrim(p_datos->>'celular'),'');
 v_origen:=p_datos->>'origen'; v_plan:=p_datos->>'plan_pago';
 v_responsable:=nullif(p_datos->>'responsable','');
 IF v_responsable IS NOT NULL AND v_responsable NOT IN ('sergio','alejandra') THEN RAISE EXCEPTION 'Responsable inválido'; END IF;
 IF v_nombre IS NULL OR length(v_nombre) NOT BETWEEN 1 AND 180 OR (v_email IS NULL AND v_cel IS NULL) OR length(COALESCE(v_email,''))>254 OR length(COALESCE(v_cel,''))>40 OR v_origen IS NULL OR v_origen NOT IN ('whatsapp','instagram','presencial','otro') OR v_plan IS NULL OR v_plan NOT IN ('anticipo','completo') THEN RAISE EXCEPTION 'Revisa los datos del cliente y del pedido'; END IF;
 IF jsonb_typeof(p_datos->'productos') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Faltan figuras'; END IF;
 IF jsonb_array_length(p_datos->'productos') NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Agrega entre 1 y 20 referencias'; END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'productos') LOOP
   v_n:=(v_item->>'cantidad')::int;v_a:=COALESCE((v_item->>'accesorios')::int,0);v_precio:=(v_item->>'precio')::bigint;v_pa:=COALESCE((v_item->>'precio_accesorio')::bigint,0);
   v_medida:=nullif(v_item->>'medida_cm','')::numeric;v_linea:=v_item->>'linea';v_llavero:=COALESCE((v_item->>'figura_llavero')::boolean,false);
   IF v_n IS NULL OR v_n NOT BETWEEN 1 AND 100 OR v_a NOT BETWEEN 0 AND 100 OR v_precio IS NULL OR v_precio NOT BETWEEN 0 AND 100000000 OR v_pa NOT BETWEEN 0 AND 100000000 OR v_linea IS NULL OR v_linea NOT IN ('personas','mascotas','personalizada') OR nullif(btrim(v_item->>'estilo'),'') IS NULL OR length(v_item->>'estilo')>120 OR length(COALESCE(v_item->>'descripcion',''))>3000 OR (v_medida IS NOT NULL AND v_medida NOT BETWEEN 3 AND 30) OR (v_llavero AND (v_medida IS NULL OR v_medida>9)) THEN RAISE EXCEPTION 'Revisa las figuras, precios y medidas'; END IF;
   v_subtotal:=v_subtotal+v_n*v_precio+v_a*v_pa;
 END LOOP;
 v_desc:=COALESCE((p_datos->>'descuento')::bigint,0);v_envio:=(p_datos->>'envio')::bigint;v_zona:=nullif(p_datos->>'zona','')::smallint;v_municipio:=nullif(p_datos->>'municipio','');
 IF v_desc<0 OR v_desc>v_subtotal OR v_envio IS NULL OR v_envio NOT BETWEEN 0 AND 10000000 OR v_subtotal>1000000000 OR length(COALESCE(p_datos->>'notas',''))>3000 OR length(COALESCE(p_datos->>'direccion',''))>1000 THEN RAISE EXCEPTION 'Revisa descuento, envío o notas'; END IF;
 v_total:=v_subtotal-v_desc+v_envio;
 -- Reutilizar cliente solamente cuando la coincidencia de contacto sea inequívoca.
 IF v_email IS NOT NULL THEN
   SELECT id INTO v_cliente FROM public.aja_clientes WHERE lower(email)=v_email AND (v_cel IS NULL OR celular=v_cel OR celular IS NULL) ORDER BY creado_en LIMIT 1;
 ELSIF v_cel IS NOT NULL THEN
   SELECT id INTO v_cliente FROM public.aja_clientes WHERE celular=v_cel ORDER BY creado_en LIMIT 1;
 END IF;
 IF v_cliente IS NULL THEN INSERT INTO public.aja_clientes(nombre,email,celular) VALUES(v_nombre,v_email,v_cel) RETURNING id INTO v_cliente; END IF;
 INSERT INTO public.aja_pedidos(clave_solicitud,cliente_id,origen,plan_pago,subtotal_cop,descuento_cop,costo_envio_cop,total_cop,cliente_snapshot,direccion_entrega,zona_envio,codigo_municipio,area_entrega,fecha_deseada,notas_taller,precio_snapshot,responsable,documento_envio)
 VALUES(p_solicitud,v_cliente,v_origen,v_plan,v_subtotal,v_desc,v_envio,v_total,jsonb_build_object('nombre',v_nombre,'email',v_email,'celular',v_cel),jsonb_build_object('direccion',COALESCE(p_datos->>'direccion',''),'municipio',COALESCE(p_datos->>'ciudad','')),v_zona,v_municipio,CASE WHEN v_zona=4 THEN 'rural' WHEN v_zona IS NOT NULL THEN 'urbana' END,nullif(p_datos->>'fecha','')::date,COALESCE(p_datos->>'notas',''),jsonb_build_object('manual',true,'productos',p_datos->'productos'),v_responsable,p_datos->'documento_envio') RETURNING id INTO v_id;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'productos') LOOP
   v_pos:=v_pos+1;v_llavero:=COALESCE((v_item->>'figura_llavero')::boolean,false);
   INSERT INTO public.aja_productos(pedido_id,posicion,linea,estilo,medida_cm,cantidad,precio_figura_cop,base,sellado,figura_llavero,descripcion)
   VALUES(v_id,v_pos,v_item->>'linea',btrim(v_item->>'estilo'),nullif(v_item->>'medida_cm','')::numeric,(v_item->>'cantidad')::int,(v_item->>'precio')::bigint,CASE WHEN v_llavero THEN false ELSE COALESCE((v_item->>'base')::boolean,false) END,CASE WHEN v_llavero THEN 'Resina UV' ELSE nullif(v_item->>'sellado','') END,v_llavero,COALESCE(v_item->>'descripcion','')) RETURNING id INTO v_producto;
   IF COALESCE((v_item->>'accesorios')::int,0)>0 THEN
     INSERT INTO public.aja_accesorios(producto_id,nombre,cantidad,precio_unitario_cop) VALUES(v_producto,'Llavero personalizado',(v_item->>'accesorios')::int,COALESCE((v_item->>'precio_accesorio')::bigint,0));
   END IF;
 END LOOP;
 INSERT INTO public.aja_historial(pedido_id,accion,detalle,autor_id) VALUES(v_id,'pedido_manual',jsonb_build_object('origen',v_origen,'total_cop',v_total,'responsable',v_responsable),auth.uid());
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('pedido',v_id) ON CONFLICT(entidad,entidad_id) DO NOTHING;
 INSERT INTO public.aja_sync_sheets(entidad,entidad_id) VALUES('cliente',v_cliente) ON CONFLICT(entidad,entidad_id) DO UPDATE SET estado='pendiente',actualizado_en=now();
 v_pago:=p_datos->'pago';
 IF v_pago IS NOT NULL AND v_pago<>'null'::jsonb THEN
   PERFORM public.aja_admin_registrar_abono(v_id,(v_pago->>'monto')::bigint,v_pago->>'medio',v_pago->>'referencia',(v_pago->>'verificado')::boolean);
 END IF;
 RETURN v_id;
END;
$crear$;
REVOKE ALL ON FUNCTION public.aja_admin_crear_pedido(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_crear_pedido(uuid,jsonb) TO authenticated;


COMMIT;
SELECT '019 · Documento privado y plazos actualizados' AS resultado;
