const fs = require('fs');
const rutaJson = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\temas_extraidos.json';
const rutaSql = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\carga_segura.sql';
const json = JSON.parse(fs.readFileSync(rutaJson, 'utf8'));

// Escapar el JSON para que sea un string literal seguro en SQL
const jsonStr = JSON.stringify(json).replace(/'/g, "''");

const sql = `
BEGIN;

-- Función temporal para cargar el JSON sin problemas de comillas
CREATE OR REPLACE FUNCTION _cargar_temas(p_json jsonb) RETURNS void AS $$
DECLARE
  t jsonb;
BEGIN
  FOR t IN SELECT * FROM jsonb_array_elements(p_json->'temas') LOOP
    INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial)
    VALUES (
      (t->>'numero')::integer,
      t->>'titulo',
      CASE
        WHEN (t->>'numero')::integer IN (6, 19) AND t->>'texto' IS NOT NULL
          THEN '<div class="txt">' || replace(replace(replace(coalesce(t->>'texto',''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || '</div>'
        ELSE coalesce(t->>'texto', '')
      END,
      coalesce(t->'multimedia', '[]'::jsonb),
      coalesce(t->>'html_especial', '')
    )
    ON CONFLICT (numero) DO NOTHING;
  END LOOP;

  -- Insertar versiones iniciales
  INSERT INTO public.versiones_temas (tema_id, contenido_html, titulo, multimedia, html_especial, actualizado_por)
  SELECT t.id, t.contenido_html, t.titulo, t.multimedia, t.html_especial, t.actualizado_por
  FROM public.temas t
  LEFT JOIN public.versiones_temas v ON v.tema_id = t.id
  WHERE v.id IS NULL;

  -- Insertar configuración
  INSERT INTO public.configuracion_curso (clave, valor) VALUES ('inicio', p_json->'inicio') ON CONFLICT (clave) DO NOTHING;
  INSERT INTO public.configuracion_curso (clave, valor) VALUES ('fin', to_jsonb(p_json->>'fin')) ON CONFLICT (clave) DO NOTHING;
  INSERT INTO public.configuracion_curso (clave, valor) VALUES ('nogif', p_json->'nogif') ON CONFLICT (clave) DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- Llamar a la función con el JSON completo
SELECT _cargar_temas('${jsonStr}'::jsonb);

-- Validaciones
DO $$
DECLARE v_temas int; v_multimedia int; v_config int;
BEGIN
  SELECT count(*) INTO v_temas FROM public.temas WHERE numero BETWEEN 1 AND 49;
  IF v_temas <> 49 THEN RAISE EXCEPTION 'FALLO: faltan temas, hay %', v_temas; END IF;
  SELECT sum(jsonb_array_length(multimedia)) INTO v_multimedia FROM public.temas WHERE numero BETWEEN 1 AND 49;
  IF v_multimedia <> 143 THEN RAISE EXCEPTION 'FALLO: multimedia = %', v_multimedia; END IF;
  SELECT count(*) INTO v_config FROM public.configuracion_curso;
  IF v_config < 3 THEN RAISE EXCEPTION 'FALLO: configuracion incompleta'; END IF;
  RAISE NOTICE 'Carga validada: 49 temas, % refs, % configs.', v_multimedia, v_config;
END $$;

-- Eliminar función temporal
DROP FUNCTION _cargar_temas(jsonb);

COMMIT;
`;

fs.writeFileSync(rutaSql, sql, 'utf8');
console.log('carga_segura.sql generado correctamente. Tamaño: ' + sql.length + ' caracteres.');
