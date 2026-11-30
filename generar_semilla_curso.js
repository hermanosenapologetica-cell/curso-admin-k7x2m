'use strict';
const fs = require('fs');
const path = require('path');
const json = JSON.parse(fs.readFileSync(path.join(__dirname, 'temas_extraidos.json'), 'utf8'));

function lit(s) {
  return "'" + String(s).replace(/'/g, "''") + "'";
}
function jsonb(v) {
  return lit(JSON.stringify(v)) + '::jsonb';
}

const contactos = [
  { nivel: 'NIVEL 1', personas: [{ nombre: 'Ernesto Williams Rojas', whatsapp: '573157820672' }, { nombre: 'Elicka Mendoza', whatsapp: '593992598716' }] },
  { nivel: 'NIVEL 2', personas: [{ nombre: 'Erick Mazier', whatsapp: '17028880613' }, { nombre: 'Federico Ronaldi', whatsapp: '595961624694' }] },
  { nivel: 'NIVEL 3', personas: [{ nombre: 'Fabio Clavijo', whatsapp: '573208322291' }, { nombre: 'Gilmar Hernández', whatsapp: '15169065923' }] }
];
const finMedia = ['a:PTT-20261126-WA0055'];

let sql = `-- Semilla no destructiva del contenido original (49 temas + INICIO/FIN/CONTACTOS).
-- ON CONFLICT DO NOTHING: no pisa ediciones ya guardadas.
BEGIN;

`;

for (const tema of json.temas) {
  const gif = json.nogif && json.nogif[String(tema.numero)] ? 'false' : 'true';
  const texto = tema.texto == null || tema.texto === '' ? 'NULL' : lit(tema.texto);
  sql += `INSERT INTO public.curso_temas (numero, titulo, texto, mostrar_gif, bloques_media, visible, updated_by)
VALUES (${tema.numero}, ${lit(tema.titulo)}, ${texto}, ${gif}, ${jsonb(tema.multimedia || [])}, true, 'semilla')
ON CONFLICT (numero) DO NOTHING;

`;
}

sql += `INSERT INTO public.curso_config (clave, valor, updated_by) VALUES
  ('fuente_contenido', ${jsonb('supabase')}, 'semilla'),
  ('inicio', ${jsonb(json.inicio)}, 'semilla'),
  ('fin_texto', ${jsonb(json.fin)}, 'semilla'),
  ('fin_media', ${jsonb(finMedia)}, 'semilla'),
  ('contactos', ${jsonb(contactos)}, 'semilla')
ON CONFLICT (clave) DO UPDATE
SET valor = EXCLUDED.valor
WHERE public.curso_config.updated_by IN ('sistema', 'semilla');

DO $$
DECLARE v_temas int;
BEGIN
  SELECT count(*) INTO v_temas FROM public.curso_temas WHERE numero BETWEEN 1 AND 49 AND eliminado_at IS NULL;
  IF v_temas <> 49 THEN
    RAISE EXCEPTION 'FALLO: se esperaban 49 temas activos, hay %', v_temas;
  END IF;
  RAISE NOTICE 'Semilla validada: % temas activos.', v_temas;
END $$;

COMMIT;
`;

const out = path.join(__dirname, 'sql', '03_semilla_contenido.sql');
fs.writeFileSync(out, sql, 'utf8');
console.log('Generado', out, 'caracteres:', sql.length);
