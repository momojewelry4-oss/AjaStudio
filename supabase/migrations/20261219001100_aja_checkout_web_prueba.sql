-- AJÁ STUDIO · Cotizador conectado, exclusivamente en pruebas.
-- No escribe en clientes, pedidos, pagos reales, producción ni sincronización.
BEGIN;
CREATE TABLE IF NOT EXISTS public.aja_checkout_invitaciones_prueba (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 creado_por uuid NOT NULL REFERENCES auth.users(id),
 creado_en timestamptz NOT NULL DEFAULT now(),
 expira_en timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
CREATE TABLE IF NOT EXISTS public.aja_checkout_web_pruebas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 invitacion_id uuid NOT NULL UNIQUE REFERENCES public.aja_checkout_invitaciones_prueba(id),
 referencia text NOT NULL UNIQUE DEFAULT ('PRUEBA-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
 cotizacion jsonb NOT NULL,
 plan_pago text NOT NULL CHECK(plan_pago IN ('anticipo','completo')),
 creado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.aja_checkout_invitaciones_prueba ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aja_checkout_web_pruebas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aja_checkout_invitaciones_prueba,public.aja_checkout_web_pruebas FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.aja_checkout_invitaciones_prueba,public.aja_checkout_web_pruebas TO service_role;
GRANT UPDATE ON public.aja_checkout_invitaciones_prueba TO service_role; -- requerido para el bloqueo atómico FOR UPDATE
ALTER TABLE public.aja_mp_sesiones_prueba ALTER COLUMN pedido_id DROP NOT NULL;
ALTER TABLE public.aja_mp_sesiones_prueba ADD COLUMN IF NOT EXISTS web_checkout_id uuid UNIQUE REFERENCES public.aja_checkout_web_pruebas(id);
ALTER TABLE public.aja_mp_sesiones_prueba DROP CONSTRAINT IF EXISTS aja_mp_origen_prueba;
ALTER TABLE public.aja_mp_sesiones_prueba ADD CONSTRAINT aja_mp_origen_prueba CHECK ((pedido_id IS NULL)<>(web_checkout_id IS NULL));

-- Solo el servidor calcula precios. No recibe precios aportados por el comprador.
CREATE OR REPLACE FUNCTION public.aja_checkout_cotizar_prueba(p_productos jsonb,p_codigo_municipio text,p_area text,p_descuento text)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $cotizar$
DECLARE v public.aja_configuraciones%ROWTYPE; m public.aja_municipios%ROWTYPE; z public.aja_zonas_envio%ROWTYPE;
 a jsonb; c jsonb; productos jsonb:='[]'; t text; estilo text; cm numeric; n int; accesorios int; mascota boolean; llavero boolean;
 per numeric; par numeric; figura bigint; extra bigint; nombres bigint; sub bigint:=0; descu bigint:=0; envio bigint; total bigint;
BEGIN
 IF jsonb_typeof(p_productos) IS DISTINCT FROM 'array' OR octet_length(p_productos::text)>50000 THEN RAISE EXCEPTION 'Carrito inválido'; END IF;
 IF jsonb_array_length(p_productos) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Carrito inválido'; END IF;
 SELECT * INTO v FROM public.aja_configuraciones WHERE clave='tarifas' AND vigente_desde<=now() ORDER BY vigente_desde DESC LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'No hay tarifas vigentes'; END IF;
 c:=v.valores;
 FOR a IN SELECT value FROM jsonb_array_elements(p_productos) LOOP
  IF jsonb_typeof(a)<>'object' OR a-'tipo'-'subcategoria'-'medida_cm'-'cantidad'-'mascota'-'accesorios'-'figura_llavero'-'base'-'sellado'<>'{}'::jsonb
     OR jsonb_typeof(a->'medida_cm') IS DISTINCT FROM 'number' OR jsonb_typeof(a->'cantidad') IS DISTINCT FROM 'number'
     OR jsonb_typeof(a->'accesorios') IS DISTINCT FROM 'number' OR jsonb_typeof(a->'mascota') IS DISTINCT FROM 'boolean'
     OR jsonb_typeof(a->'figura_llavero') IS DISTINCT FROM 'boolean' OR jsonb_typeof(a->'base') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Figura inválida'; END IF;
  t:=a->>'tipo'; estilo:=a->>'subcategoria'; cm:=(a->>'medida_cm')::numeric;
  IF (a->>'cantidad')!~'^[0-9]{1,3}$' OR (a->>'accesorios')!~'^[0-9]{1,3}$' THEN RAISE EXCEPTION 'Cantidad inválida'; END IF;
  n:=(a->>'cantidad')::int; accesorios:=(a->>'accesorios')::int; mascota:=(a->>'mascota')::boolean; llavero:=(a->>'figura_llavero')::boolean;
  IF n NOT BETWEEN 1 AND 100 OR accesorios NOT BETWEEN 0 AND 100 OR cm NOT BETWEEN 3 AND 30
     OR (a->>'sellado') IS NULL OR (a->>'sellado') NOT IN ('Resina UV','Laca mate')
     OR (llavero AND (cm>9 OR (a->>'base')::boolean OR a->>'sellado'<>'Resina UV'))
     OR (mascota AND t IS DISTINCT FROM 'personas') THEN RAISE EXCEPTION 'Configuración de figura inválida'; END IF;
  per:=round(cm*(c->>'individualPorCm')::numeric);
  par:=round(((c->>'pareja7_5cm')::numeric+(cm-7.5)*((c->>'pareja12cm')::numeric-(c->>'pareja7_5cm')::numeric)/4.5)/1000)*1000;
  CASE
   WHEN t='personas' AND estilo IN ('Individual','Parejitas') AND cm IN (7.5,9) THEN figura:=n*CASE WHEN estilo='Parejitas' THEN par ELSE per END;
   WHEN t='personalizada' AND estilo IS NULL THEN figura:=(n/2)*par+(n%2)*per;
   WHEN t='mascotas' AND estilo='Realistas' THEN figura:=n*per;
   WHEN t='mascotas' AND estilo='Bonitos y Gorditos' AND cm=5.5 THEN figura:=n*(c->>'bonitosYGorditos')::bigint;
   WHEN t='mascotas' AND estilo='Cabezoncitos' AND cm=5 THEN figura:=n*(c->>'cabezoncitos')::bigint;
   ELSE RAISE EXCEPTION 'Categoría o medida inválida';
  END CASE;
  extra:=CASE WHEN mascota THEN n*(CASE WHEN cm=7.5 THEN c->>'mascotaAdicionalS' ELSE c->>'mascotaAdicionalM' END)::bigint ELSE 0 END;
  nombres:=accesorios*(c->>'accesorio')::bigint;
  IF figura IS NULL OR extra IS NULL OR nombres IS NULL OR figura<=0 OR extra<0 OR nombres<0 THEN RAISE EXCEPTION 'Tarifa inválida'; END IF;
  sub:=sub+figura+extra+nombres;
  productos:=productos||jsonb_build_array(a||jsonb_build_object('precio_figura_cop',figura,'precio_mascota_cop',extra,'precio_accesorios_cop',nombres));
 END LOOP;
 IF coalesce(trim(p_descuento),'')<>'' THEN
  IF upper(trim(p_descuento)) IS DISTINCT FROM upper(c->'descuento'->>'codigo') OR (c->'descuento'->>'porcentaje')::numeric NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Descuento inválido'; END IF;
  descu:=round(sub*(c->'descuento'->>'porcentaje')::numeric/100);
 END IF;
 IF p_area IS NULL OR p_area NOT IN ('urbana','rural') THEN RAISE EXCEPTION 'Tipo de entrega inválido'; END IF;
 SELECT * INTO m FROM public.aja_municipios WHERE codigo=p_codigo_municipio;
 IF NOT FOUND THEN RAISE EXCEPTION 'Municipio inválido'; END IF;
 SELECT * INTO z FROM public.aja_zonas_envio WHERE zona=CASE WHEN p_area='rural' OR m.area_no_municipalizada THEN 4 ELSE m.zona_urbana END;
 IF NOT FOUND THEN RAISE EXCEPTION 'Zona inválida'; END IF;
 envio:=CASE WHEN z.minimo_gratis_cop IS NOT NULL AND sub-descu>=z.minimo_gratis_cop THEN 0 ELSE z.tarifa_cop END;
 total:=sub-descu+envio;
 IF total IS NULL OR total NOT BETWEEN 2 AND 999999999 THEN RAISE EXCEPTION 'Total inválido'; END IF;
 RETURN jsonb_build_object('version_precio_id',v.id,'vigente_desde',v.vigente_desde,'productos',productos,'subtotal_cop',sub,'descuento_cop',descu,'envio_cop',envio,'total_cop',total,'zona',z.zona,'municipio',m.nombre,'departamento',m.departamento,'codigo_municipio',m.codigo,'area',CASE WHEN m.area_no_municipalizada THEN 'rural' ELSE p_area END,'codigo_descuento',CASE WHEN descu>0 THEN upper(trim(p_descuento)) ELSE '' END);
END;
$cotizar$;
REVOKE ALL ON FUNCTION public.aja_checkout_cotizar_prueba(jsonb,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_checkout_cotizar_prueba(jsonb,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_checkout_crear_prueba(p_hash text,p_productos jsonb,p_codigo_municipio text,p_area text,p_descuento text,p_plan text,p_esperada jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $crear$
DECLARE i public.aja_checkout_invitaciones_prueba%ROWTYPE; w public.aja_checkout_web_pruebas%ROWTYPE; c jsonb; 
BEGIN
 SELECT * INTO i FROM public.aja_checkout_invitaciones_prueba WHERE token_hash=p_hash AND expira_en>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invitación de prueba inválida o vencida'; END IF;
 SELECT * INTO w FROM public.aja_checkout_web_pruebas WHERE invitacion_id=i.id;
 IF FOUND THEN
  RETURN jsonb_build_object('creado',true,'ya_creado',true,'referencia',w.referencia,'cotizacion',w.cotizacion,'plan_pago',w.plan_pago);
 END IF;
 IF p_plan IS NULL OR p_plan NOT IN ('completo','anticipo') THEN RAISE EXCEPTION 'Plan de pago inválido'; END IF;
 c:=public.aja_checkout_cotizar_prueba(p_productos,p_codigo_municipio,p_area,p_descuento);
 IF c IS DISTINCT FROM p_esperada THEN RETURN jsonb_build_object('creado',false,'cotizacion',c); END IF;
 INSERT INTO public.aja_checkout_web_pruebas(invitacion_id,cotizacion,plan_pago) VALUES(i.id,c,p_plan) RETURNING * INTO w;
 INSERT INTO public.aja_mp_sesiones_prueba(web_checkout_id,referencia,total_cop,plan_pago,token_hash,mixto,recargo_bps)
 VALUES(w.id,w.referencia,(c->>'total_cop')::bigint,p_plan,p_hash,true,500);
 RETURN jsonb_build_object('creado',true,'ya_creado',false,'referencia',w.referencia,'cotizacion',c,'plan_pago',p_plan);
END;
$crear$;
REVOKE ALL ON FUNCTION public.aja_checkout_crear_prueba(text,jsonb,text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_checkout_crear_prueba(text,jsonb,text,text,text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.aja_admin_checkout_prueba_listar()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $listar$
BEGIN
 IF NOT public.aja_es_admin() THEN RAISE EXCEPTION 'Acceso denegado' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(row_to_json(q) ORDER BY q.creado_en DESC) FROM (
 SELECT w.id,w.referencia,w.cotizacion,w.plan_pago,w.creado_en,s.expira_en,
 coalesce((SELECT sum(i.monto_cop) FROM public.aja_mp_intentos_prueba i WHERE i.sesion_id=s.id AND i.estado='aprobado'),0) AS pagado_cop,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'medio',i.medio,'finalidad',i.finalidad,'monto_cop',i.monto_cop,'recargo_cop',i.recargo_cop,'estado',i.estado) ORDER BY i.creado_en) FROM public.aja_mp_intentos_prueba i WHERE i.sesion_id=s.id),'[]'::jsonb) AS intentos
 FROM public.aja_checkout_web_pruebas w JOIN public.aja_mp_sesiones_prueba s ON s.web_checkout_id=w.id ORDER BY w.creado_en DESC LIMIT 30
 ) q),'[]'::jsonb);
END;
$listar$;
REVOKE ALL ON FUNCTION public.aja_admin_checkout_prueba_listar() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_admin_checkout_prueba_listar() TO authenticated;
COMMIT;
SELECT 'Cotizador de prueba instalado, sin modificar pedidos reales ni Sheets.' AS resultado;
