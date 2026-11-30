const fs = require('fs');
const rutaJson = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\temas_extraidos.json';
const rutaSql = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\carga_inicial.sql';

const json = JSON.parse(fs.readFileSync(rutaJson, 'utf8'));
const jsonStr = JSON.stringify(json).replace(/'/g, "''");

const sql = `BEGIN;
CREATE TEMP TABLE _temas_json (contenido jsonb) ON COMMIT DROP;
INSERT INTO _temas_json (contenido) VALUES ('${jsonStr}'::jsonb);

INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial)
SELECT
  (t->>'numero')::integer,
  t->>'titulo',
  CASE
    WHEN (t->>'numero')::integer IN (6, 19) AND t->>'texto' IS NOT NULL
      THEN '<div class="txt">' || replace(replace(replace(coalesce(t->>'texto',''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || '</div>'
    ELSE coalesce(t->>'texto', '')
  END,
  coalesce(t->'multimedia', '[]'::jsonb),
  coalesce(t->>'html_especial', '')
FROM _temas_json, jsonb_array_elements(contenido->'temas') AS t
ON CONFLICT (numero) DO NOTHING;

INSERT INTO public.versiones_temas (tema_id, contenido_html, titulo, multimedia, html_especial, actualizado_por)
SELECT t.id, t.contenido_html, t.titulo, t.multimedia, t.html_especial, t.actualizado_por
FROM public.temas t
LEFT JOIN public.versiones_temas v ON v.tema_id = t.id
WHERE v.id IS NULL;

INSERT INTO public.configuracion_curso (clave, valor) SELECT 'inicio', (contenido->'inicio') FROM _temas_json ON CONFLICT (clave) DO NOTHING;
INSERT INTO public.configuracion_curso (clave, valor) SELECT 'fin', to_jsonb(contenido->>'fin') FROM _temas_json ON CONFLICT (clave) DO NOTHING;
INSERT INTO public.configuracion_curso (clave, valor) SELECT 'nogif', (contenido->'nogif') FROM _temas_json ON CONFLICT (clave) DO NOTHING;

DO $$
DECLARE
  v_temas int;
  v_multimedia int;
  v_config int;
  v_sin_version text;
BEGIN
  SELECT count(*) INTO v_temas FROM public.temas WHERE numero BETWEEN 1 AND 49;
  IF v_temas <> 49 THEN RAISE EXCEPTION 'FALLO: faltan temas'; END IF;
  SELECT string_agg(t.numero::text, ', ') INTO v_sin_version
  FROM public.temas t WHERE t.numero BETWEEN 1 AND 49
    AND NOT EXISTS (SELECT 1 FROM public.versiones_temas v WHERE v.tema_id = t.id);
  IF v_sin_version IS NOT NULL THEN RAISE EXCEPTION 'FALLO: temas sin version: %', v_sin_version; END IF;
  SELECT sum(jsonb_array_length(multimedia)) INTO v_multimedia FROM public.temas WHERE numero BETWEEN 1 AND 49;
  IF v_multimedia <> 143 THEN RAISE EXCEPTION 'FALLO: multimedia = %', v_multimedia; END IF;
  SELECT count(*) INTO v_config FROM public.configuracion_curso;
  IF v_config < 3 THEN RAISE EXCEPTION 'FALLO: configuracion incompleta'; END IF;
  IF length((SELECT html_especial FROM public.temas WHERE numero=26)) < 100 THEN RAISE EXCEPTION 'FALLO: CONTACTOS'; END IF;
  RAISE NOTICE 'Carga validada: 49 temas, % refs, % configs.', v_multimedia, v_config;
END $$;
COMMIT;
`;

fs.writeFileSync(rutaSql, sql, 'utf8');
console.log('carga_inicial.sql generado correctamente.');
