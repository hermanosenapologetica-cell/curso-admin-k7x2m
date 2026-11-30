const fs = require('fs');
const rutaJson = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\temas_extraidos.json';
const rutaSql = 'C:\\Users\\Edgar\\Desktop\\CURSO-WEB\\carga_temas.sql';
const json = JSON.parse(fs.readFileSync(rutaJson, 'utf8'));
let sql = 'BEGIN;\n';
for (const tema of json.temas) {
    const titulo = tema.titulo.replace(/'/g, "''");
    let contenido = (tema.texto || '').replace(/'/g, "''");
    if (tema.numero === 6 || tema.numero === 19) {
        contenido = '<div class="txt">' + contenido.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</div>';
    }
    const multimedia = JSON.stringify(tema.multimedia || []).replace(/'/g, "''");
    const htmlEspecial = (tema.html_especial || '').replace(/'/g, "''");
    sql += `INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (${tema.numero}, '${titulo}', '${contenido}', '${multimedia}'::jsonb, '${htmlEspecial}') ON CONFLICT (numero) DO NOTHING;\n`;
}
sql += `
INSERT INTO public.versiones_temas (tema_id, contenido_html, titulo, multimedia, html_especial, actualizado_por)
SELECT t.id, t.contenido_html, t.titulo, t.multimedia, t.html_especial, t.actualizado_por
FROM public.temas t LEFT JOIN public.versiones_temas v ON v.tema_id = t.id WHERE v.id IS NULL;
INSERT INTO public.configuracion_curso (clave, valor) VALUES ('inicio', '${JSON.stringify(json.inicio).replace(/'/g, "''")}'::jsonb) ON CONFLICT (clave) DO NOTHING;
INSERT INTO public.configuracion_curso (clave, valor) VALUES ('fin', '${JSON.stringify(json.fin).replace(/'/g, "''")}'::jsonb) ON CONFLICT (clave) DO NOTHING;
INSERT INTO public.configuracion_curso (clave, valor) VALUES ('nogif', '${JSON.stringify(json.nogif).replace(/'/g, "''")}'::jsonb) ON CONFLICT (clave) DO NOTHING;
DO $$
DECLARE v_temas int; v_multimedia int; v_config int;
BEGIN
  SELECT count(*) INTO v_temas FROM public.temas WHERE numero BETWEEN 1 AND 49;
  IF v_temas <> 49 THEN RAISE EXCEPTION 'FALLO: faltan temas'; END IF;
  SELECT sum(jsonb_array_length(multimedia)) INTO v_multimedia FROM public.temas WHERE numero BETWEEN 1 AND 49;
  IF v_multimedia <> 143 THEN RAISE EXCEPTION 'FALLO: multimedia = %', v_multimedia; END IF;
  SELECT count(*) INTO v_config FROM public.configuracion_curso;
  IF v_config < 3 THEN RAISE EXCEPTION 'FALLO: configuracion incompleta'; END IF;
  RAISE NOTICE 'Carga validada: 49 temas, % refs, % configs.', v_multimedia, v_config;
END $$;
COMMIT;
`;
fs.writeFileSync(rutaSql, sql, 'utf8');
console.log('carga_temas.sql generado correctamente. Tamaño: ' + sql.length + ' caracteres.');
