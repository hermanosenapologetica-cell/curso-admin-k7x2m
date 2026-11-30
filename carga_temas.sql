BEGIN;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (1, 'Dónde veo mi número de celular completo ?', '', '["i:IMG-20260525-WA0007.jpg","a:AUD-20251114-WA0012","v:VID-20261123-WA0006"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (2, 'Cómo buscar un nombre o un número de celular ?', '', '["i:IMG-20251115-WA0031.jpg","v:VID-20261123-WA0007"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (3, 'Funciones principales del "ADMINISTRADOR".', '', '["i:IMG-20251115-WA0032.jpg","a:AUD-20251114-WA0013","a:AUD-20251114-WA0014","a:AUD-20251114-WA0015","a:AUD-20251114-WA0016","a:AUD-20251114-WA0017"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (4, 'Formato control de evaluaciones.', '', '["a:AUD-20251114-WA0018","i:IMG-20260525-WA0010.jpg","i:IMG-20260525-WA0011.jpg","i:IMG-20260525-WA0012.jpg","i:IMG-20240725-WA0006.jpg","d:DOC-20260525-WA0037.docx|Formato en Word (solo descargar)|dl","d:formato-control-evaluaciones.pdf|Formato control de envío de evaluaciones"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (5, 'Identificación del administrador.', '', '["i:IMG-20260525-WA0013.jpg","v:VID-20261123-WA0008"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (6, 'Chat Conversacional (Miércoles).', '<div class="txt">🚨📌NOTA:

El día de hoy (Miércoles) al mediodía (horario Venezuela) se abrirá el... 🔓

✨CONVERSATORIO (CHAT)✨

...la finalidad es compartir acerca del Tema inmediato visto: 🎯

¿Qué te pareció? 🙂
¿Qué aprendiste y no sabías? 📊
¿Qué citas bíblicas debieron estar en el tema y por qué? 📖

Por favor participar con cordura y respeto.
Identificarse al final con su NOMBRE y PAÍS. 🌎

Se prohíbe adjuntar fotografías, cadenas, enlaces de vídeos, enviar privados a listado de alumnos y/o estudiantes (respetar su privacidad), etc. 🚫

Y recordar las Reglas del Grupo. 📝</div>', '["i:IMG-20260526-WA0003.jpg","a:AUD-20251114-WA0019"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (7, 'Normas y reglas.', '', '["i:IMG-20260526-WA0004.jpg","i:IMG-20250618-WA0004.jpg","i:IMG-20251114-WA0020.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (8, 'Cómo publicar el tema en el grupo de WhatsApp', '', '["i:IMG-20260526-WA0005.jpg","v:VID-20261123-WA0010"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (9, 'Ejercicio y ejemplo de cómo no se debe publicar', '', '["i:IMG-20260526-WA0007.jpg","a:AUD-20251114-WA0028","i:IMG-20261123-WA0011.jpg","i:IMG-20251114-WA0027.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (10, 'Cada cuándo revisar los mensajes ?', '', '["i:IMG-20251116-WA0007.jpg","i:IMG-20260526-WA0008.jpg","a:AUD-20251114-WA0029"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (11, 'Cómo restablecer un enlace ?', '', '["i:IMG-20251116-WA0008.jpg","v:VID-20261124-WA0005"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (12, 'Cómo abrir un chat ?', '', '["i:IMG-20260526-WA0009.jpg","v:VID-20261124-WA0007"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (13, 'Cómo cerrar un chat ?', '', '["i:IMG-20260526-WA0010.jpg","v:VID-20261124-WA0006"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (14, 'Cómo compartir archivos DOC y PDF ?', '', '["i:IMG-20251116-WA0009.jpg","n:Video no disponible: WhatsApp lo exportó como \"multimedia omitido\"."]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (15, 'Cómo copiar y compartir un enlace ?', '', '["i:IMG-20251116-WA0010.jpg","v:VID-20261124-WA0010"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (16, 'Cómo proteger Telegram ?', '', '["i:IMG-20251116-WA0011.jpg","v:VID-20261124-WA0011","a:AUD-20251201-WA0019"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (17, 'Cómo subir un video y un enlace a grupos de Facebook ?', '', '["i:IMG-20251116-WA0014.jpg","a:AUD-20251201-WA0020"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (18, 'Cuál es la cobertura y alcance de los administradores ?', '', '["i:IMG-20251116-WA0015.jpg","a:AUD-20251114-WA0053"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (19, 'Estructura del curso.', '<div class="txt">ESTRUCTURA DEL CURSO

Los TEMAS se publican cada semana de la forma siguiente:

a) Los lunes la primera parte.
b) Los martes la segunda parte, hay temas con tercera parte.
c) Los miércoles los audios (hay temas sin audio), cuestionarios y chat-conversacional. (Hay temas sin cuestionario.)

El tema se publica la noche anterior o el mismo día temprano por la mañana.

El tema es publicado por WhatsApp en tres formas de estudio; el alumno estudiará con el método que más le agrade (siempre recibirá automáticamente las tres formas):

a) Tema escrito simple como un mensaje.
b) Tema en archivo DOC y PDF (el alumno deberá contar con la aplicación de su elección para abrirlo, leerlo e imprimirlo).
c) Tema en audios.

El Chat o Conversacional se abre los miércoles a las 12 am horario de Venezuela (las reglas para su uso se publican cada miércoles).

Los temas incluyen el enlace del video del Padre Luis Toro. (Hay videos ya no disponibles en YouTube.)

La vigencia del cuestionario inicia el miércoles que se publica, hasta el próximo miércoles a las 6 pm hora de Venezuela.

Todo alumno que elija contestar el cuestionario debe contar con un CORREO ELECTRÓNICO.

Es elección libre del alumno contestar SÍ o NO el cuestionario, sin que afecte su permanencia en el curso.

El alumno que SÍ opte por contestar el cuestionario deberá obtener un 70% (mínimo) de respuestas acertadas en cada examen, de cada uno de los tres niveles del curso; solo así obtendrá un certificado con la firma del Padre Luis Toro.

No está permitido que un alumno envíe mensajes a otro alumno; de suceder esto, reportarlo de inmediato a su administrador del grupo, podría causar baja del curso.</div>', '["i:IMG-20261124-WA0015.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (20, 'Dónde sacar los temas a publicar ?', '', '["i:IMG-20260527-WA0008.jpg","a:AUD-20251114-WA0054","i:IMG-20251114-WA0055.jpg","a:AUD-20251114-WA0056","i:IMG-20260527-WA0009.jpg","i:IMG-20261124-WA0018.jpg","i:IMG-20261124-WA0022.jpg","v:VID-20261124-WA0023"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (21, 'Qué actividad será asignada al concluir el curso ?', '', '["i:IMG-20260527-WA0010.jpg","a:AUD-20251114-WA0053"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (22, 'Cómo identificar para quién va dirigida una publicación ?', '', '["i:IMG-20260527-WA0011.jpg","a:AUD-20251114-WA0059","i:IMG-20260527-WA0012.jpg","n:El sticker verde del que habla el audio es este 👇👇👇","i:IMG-20260527-WA0013.jpg","n:Se ha ido cambiando, no afecta el color, la forma o la imagen; deben poner atención de lo que dice 👇👇","s:STK-20260407-WA0002.webp","a:AUD-20251115-WA0003","i:IMG-20260527-WA0015.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (23, 'Cuándo ABRIR y CERRAR el Chat o Conversacional ?', '', '["i:IMG-20260527-WA0016.jpg","a:AUD-20251115-WA0004"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (24, 'Cómo compartir AUDIOS y/o VIDEOS ?', '', '["i:IMG-20260527-WA0017.jpg","i:IMG-20251115-WA0005.jpg","a:AUD-20251115-WA0007","a:AUD-20251115-WA0008"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (25, 'Qué hacer si no existe la opción de compartir ?', '', '["i:IMG-20260527-WA0019.jpg","a:AUD-20251115-WA0009","i:IMG-20260527-WA0020.jpg","i:IMG-20260527-WA0021.jpg","i:IMG-20251115-WA0010.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (26, 'Generalidades del Cuestionario.', '', '["i:IMG-20260528-WA0000.jpg","a:AUD-20251202-WA0013","a:AUD-20251115-WA0011","a:AUD-20251115-WA0012","a:AUD-20251115-WA0013","d:DOC-20260215-WA0156.pdf|Aviso oficial: responsables de cuestionarios (PDF)"]'::jsonb, '<div class="ct"><h3>Responsables de cuestionarios</h3><p>Si tienen algún pendiente con sus cuestionarios, calificaciones o certificados, contacten directamente al responsable de su nivel (toquen el número para abrir su WhatsApp).</p><h3>NIVEL 1</h3><p>👤 Ernesto Williams Rojas · <a href="https://wa.me/573157820672" target="_blank" rel="noopener">+573157820672</a></p><p>👤 Elicka Mendoza · <a href="https://wa.me/593992598716" target="_blank" rel="noopener">+593992598716</a></p><h3>NIVEL 2</h3><p>👤 Erick Mazier · <a href="https://wa.me/17028880613" target="_blank" rel="noopener">+17028880613</a></p><p>👤 Federico Ronaldi · <a href="https://wa.me/595961624694" target="_blank" rel="noopener">+595961624694</a></p><h3>NIVEL 3</h3><p>👤 Fabio Clavijo · <a href="https://wa.me/573208322291" target="_blank" rel="noopener">+573208322291</a></p><p>👤 Gilmar Hernández · <a href="https://wa.me/15169065923" target="_blank" rel="noopener">+15169065923</a></p></div>') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (27, 'Prohibido enviar mensajes y/o realizar llamadas al privado de los alumnos.', '', '["i:IMG-20260528-WA0003.jpg","a:AUD-20260528-WA0001","a:AUD-20251115-WA0015","a:AUD-20251115-WA0016"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (28, 'A quién designar como administrador del grupo ?', '', '["i:IMG-20260528-WA0005.jpg","a:AUD-20251115-WA0017","a:AUD-20251115-WA0018"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (29, 'Permanencia del alumno y del administrador en el mismo grupo durante el curso. Oficina de los Administradores.', '', '["i:IMG-20260528-WA0002.jpg","a:AUD-20251115-WA0019","a:AUD-20251115-WA0020"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (30, 'Logotipo oficial para promover el curso.', '', '["i:IMG-20260528-WA0004.jpg","i:IMG-20261124-WA0022.jpg","a:AUD-20251202-WA0023"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (31, 'Video promocional, para acompañar el logotipo anterior.', '', '["i:IMG-20260528-WA0006.jpg","v:VID-20261125-WA0007","i:IMG-20260528-WA0008.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (32, 'No molestar al alumno en su teléfono privado.', '', '["i:IMG-20260528-WA0007.jpg","a:AUD-20251203-WA0011"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (33, 'Cómo crear un grupo nuevo ?', '', '["i:IMG-20260528-WA0009.jpg","v:VID-20261125-WA0009"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (34, 'Cómo cambiar o agregar un logotipo a un grupo ?', '', '["i:IMG-20260528-WA0011.jpg","a:AUD-20251115-WA0021","v:VID-20261125-WA0008"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (35, 'Qué permisos activar o desactivar para los alumnos en el grupo de WhatsApp ?', '', '["i:IMG-20260528-WA0010.jpg","v:VID-20261125-WA0010"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (36, 'Información del perfil del administrador en WhatsApp.', '', '["i:IMG-20260529-WA0003.jpg","i:IMG-20261126-WA0022.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (37, 'Cómo identificar a mis administradores del grupo o comunicarme con ellos ?', '', '["i:IMG-20260529-WA0002.jpg","v:VID-20261126-WA0023"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (38, 'Cómo abrir y cerrar el chat ? (recordatorio y repaso)', '', '["i:IMG-20260529-WA0007.jpg","v:VID-20261126-WA0024"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (39, 'Cómo resetear un enlace en TELEGRAM ?', '', '["i:IMG-20260529-WA0008.jpg","v:VID-20261126-WA0025"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (40, 'Cómo evitar el hackeo o robo de un grupo ?', '', '["i:IMG-20260529-WA0009.jpg","a:AUD-20251203-WA0018"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (41, 'Cómo "crear una copia de seguridad" en WhatsApp ?', '', '["i:IMG-20260529-WA0006.jpg","v:VID-20261126-WA0026"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (42, 'Cómo identificar y buscar una llamada recibida por WhatsApp ?', '', '["i:IMG-20260529-WA0005.jpg","v:VID-20261126-WA0027","v:VID-20261126-WA0028"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (43, 'Cómo proteger el WhatsApp en dos pasos', '', '["i:IMG-20260529-WA0010.jpg","v:VID-20261126-WA0029"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (44, 'Cómo hacer una captura de pantalla en un teléfono Samsung', '', '["i:IMG-20260529-WA0011.jpg","v:VID-20261126-WA0030"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (45, 'Qué información debe tener o contener mi grupo de WhatsApp', '', '["i:IMG-20261126-WA0031.jpg","v:VID-20261126-WA0033"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (46, 'Cómo colocar una imagen o un video promocional a un enlace', '', '["i:IMG-20261126-WA0034.jpg","v:VID-20261126-WA0036"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (47, 'Cómo se usa la Inteligencia Artificial', '', '["i:IMG-20261126-WA0035.jpg","v:VID-20261126-WA0039"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (48, 'Opciones para realizar el apoyo a los alumnos', '', '["i:IMG-20261126-WA0037.jpg","v:VID-20261126-WA0038"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;
INSERT INTO public.temas (numero, titulo, contenido_html, multimedia, html_especial) VALUES (49, 'Curso Apologética Católica', '', '["n:Índice de todos los temas. Busca el número y toca el botón # Tema de arriba para ir directo.","i:indice-temas-2.jpg","i:IMG-20261126-WA0040.jpg"]'::jsonb, '') ON CONFLICT (numero) DO NOTHING;

INSERT INTO public.versiones_temas (tema_id, contenido_html, titulo, multimedia, html_especial, actualizado_por)
SELECT t.id, t.contenido_html, t.titulo, t.multimedia, t.html_especial, t.actualizado_por
FROM public.temas t LEFT JOIN public.versiones_temas v ON v.tema_id = t.id WHERE v.id IS NULL;
INSERT INTO public.configuracion_curso (clave, valor) VALUES ('inicio', '["i:bienvenida.jpg","v:VID-20261122-WA0013","v:alma-misionera","v:VID-20261123-WA0004","a:AUD-20251114-WA0011","i:IMG-20260525-WA0005.jpg","a:AUD-20251114-WA0008","a:AUD-20251114-WA0009","a:AUD-20251114-WA0010","d:DOC-20260525-WA0014.pdf|Tema: ¿Para ustedes qué es la Administración?"]'::jsonb) ON CONFLICT (clave) DO NOTHING;
INSERT INTO public.configuracion_curso (clave, valor) VALUES ('fin', '"COMUNICADO - FIN DE MINI TUTORIALES\n\nDamos hoy por concluido el envío de mini tutoriales autodidactas.\n\nLa directiva agradece a todos los futuros administradores su interés en haber tomado los presentes mini tutoriales.\n\n🙏 AGRADECIMIENTO ESPECIAL\n\nLa dirección general agradece a los hermanos coordinadores:\n• Edgar Hernández - Creador de contenidos\n• Gil Valdez - Encargado de supervisar y dar acceso al grupo a los nuevos administradores\n\n📌 AVISO PARA FUTUROS ADMINISTRADORES\n\nSi tienen la habilidad de editar un mini tutorial sobre un tema de utilidad para este curso, con toda confianza háganselo llegar al responsable por privado. Si requieren un mini tutorial de interés general para este grupo, también pueden pedirlo."'::jsonb) ON CONFLICT (clave) DO NOTHING;
INSERT INTO public.configuracion_curso (clave, valor) VALUES ('nogif', '{"11":1,"21":1}'::jsonb) ON CONFLICT (clave) DO NOTHING;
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
