-- Consulta por código privado de alta entropía, sin depender del proveedor CAPTCHA.
-- No cambia los códigos, enlaces, pedidos, pagos ni la verificación de las compras.
BEGIN;
CREATE TABLE IF NOT EXISTS public.aja_limite_consulta_codigo(
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 ventana timestamptz NOT NULL,
 intentos integer NOT NULL CHECK(intentos BETWEEN 0 AND 180)
);
ALTER TABLE public.aja_limite_consulta_codigo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aja_limite_consulta_codigo FROM PUBLIC,anon,authenticated;

-- Un solo contador global de ventana fija, sin duplicar datos por intento ni IP.
-- El RPC original conserva su validación de revocación, caducidad y 10
-- sesiones nuevas por pedido/minuto. El servicio nunca devuelve datos con un
-- código incorrecto. No utilizar este RPC para autorizar compras públicas.
CREATE OR REPLACE FUNCTION public.aja_codigo_abrir_limitado(p_codigo_hash text,p_token_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_ahora timestamptz:=date_trunc('minute',clock_timestamp()); n integer;
BEGIN
 IF p_codigo_hash IS NULL OR p_token_hash IS NULL OR p_codigo_hash !~ '^[a-f0-9]{64}$' OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
  RETURN 'invalido';
 END IF;
 INSERT INTO public.aja_limite_consulta_codigo AS l(id,ventana,intentos) VALUES(true,v_ahora,1)
 ON CONFLICT(id) DO UPDATE SET
  ventana=greatest(l.ventana,EXCLUDED.ventana),
  intentos=CASE WHEN l.ventana<EXCLUDED.ventana THEN 1 ELSE l.intentos+1 END
 WHERE l.ventana<EXCLUDED.ventana OR l.intentos<180
 RETURNING intentos INTO n;
 IF NOT FOUND THEN RETURN 'limite'; END IF;
 IF public.aja_codigo_abrir(p_codigo_hash,p_token_hash) THEN RETURN 'ok'; END IF;
 RETURN 'invalido';
END $$;
REVOKE ALL ON FUNCTION public.aja_codigo_abrir_limitado(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aja_codigo_abrir_limitado(text,text) TO service_role;
COMMIT;
NOTIFY pgrst, 'reload schema';
SELECT 'Consulta privada por codigo instalada. No se modificaron los pedidos.' AS resultado;
