/* admin/editor_temas.js — Editor visual de los 49 temas. Fase 2.2.
 * Permite al superadministrador consultar, editar, previsualizar y guardar los 49 temas.
 * Integración completa con curso_temas y curso_historial en Supabase.
 */
(function () {
  'use strict';

  /* ===== Tipos de media ===== */
  const TIPO_LABEL = { i: 'Imagen', a: 'Audio', v: 'Video', s: 'Sticker', d: 'Documento', n: 'Nota' };

  /* ===== Contenido original embebido (fuente de verdad cuando no hay datos en Supabase) ===== */
  const TITULOS_ORIGINALES = [];

  const MEDIA_ORIGINALES = {};

  const TXT_ORIGINALES = {};

  const NOGIF_ORIGINALES = { 11: true, 21: true };

  const INICIO_ORIGINAL = [];
  const FIN_TEXTO_ORIGINAL = '';
  const FIN_MEDIA_ORIGINAL = [];
  const CONTACTOS_ORIGINAL = [];

  const fecha = (v) => { const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }); };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const emailOwn = (own) => (own.fila && own.fila.email) || 'editor';

  const CORREO_SUPERADMIN = 'hermanosenapologetica@gmail.com';
  function esEdgarSuperadmin(own) {
    const correo = String((own && own.fila && own.fila.email) || (own && own.email) || '').trim().toLowerCase();
    return !!own && own.rol === 'superadmin' && correo === CORREO_SUPERADMIN;
  }

  // Lista blanca reproducible de subidas (misma en wysiwyg_curso.js).
  const SUBIDAS_PERMITIDAS = {
    jpg:  { mimes: ['image/jpeg'], maxMB: 15 },
    jpeg: { mimes: ['image/jpeg'], maxMB: 15 },
    png:  { mimes: ['image/png'], maxMB: 15 },
    webp: { mimes: ['image/webp'], maxMB: 15 },
    gif:  { mimes: ['image/gif'], maxMB: 15 },
    m4a:  { mimes: ['audio/mp4', 'audio/x-m4a', 'audio/m4a'], maxMB: 50 },
    mp3:  { mimes: ['audio/mpeg'], maxMB: 50 },
    opus: { mimes: ['audio/opus', 'audio/ogg'], maxMB: 50 },
    mp4:  { mimes: ['video/mp4'], maxMB: 100 },
    pdf:  { mimes: ['application/pdf'], maxMB: 25 },
    docx: { mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], maxMB: 25 }
  };
  function validarArchivoSubida(file) {
    const nombre = String((file && file.name) || '');
    const ext = (nombre.split('.').pop() || '').toLowerCase();
    const regla = SUBIDAS_PERMITIDAS[ext];
    if (!regla) return 'Tipo de archivo no permitido: .' + ext + '. Permitidos: jpg, jpeg, png, webp, gif, m4a, mp3, opus, mp4, pdf, docx.';
    const mime = String((file && file.type) || '').toLowerCase();
    if (mime && regla.mimes.indexOf(mime) === -1) return 'El tipo MIME (' + mime + ') no coincide con la extensión .' + ext + '; archivo rechazado.';
    if (!file.size) return 'El archivo está vacío; subida rechazada.';
    if (file.size > regla.maxMB * 1024 * 1024) return 'El archivo supera el máximo de ' + regla.maxMB + ' MB para .' + ext + '; subida rechazada.';
    return null;
  }

  function errorMigracionIncompleta(err) {
    if (err && /column .* does not exist|PGRST204/i.test(err.message || '')) {
      return new Error('Migración incompleta en Supabase: falta una columna enriquecida de curso_temas (titulo_html, texto_html, estilos o html_especial). No se guardó nada para no perder datos. Detalle: ' + err.message);
    }
    return err;
  }
  function verificarFilasAfectadas(res, descripcion) {
    if (res.error) throw errorMigracionIncompleta(res.error);
    if (!Array.isArray(res.data) || res.data.length === 0) {
      throw new Error('No se guardó ' + descripcion + ': Supabase no afectó ninguna fila (revisa permisos/RLS o que el registro exista).');
    }
    return res.data;
  }

  function esMediaHtml(m) { return String(m || '').indexOf('html:') === 0; }
  function mediaSinHtml(list) { return (Array.isArray(list) ? list : []).filter((m) => !esMediaHtml(m)); }

  function tipoDesdeArchivo(nombre, mime) {
    const n = String(nombre || '').toLowerCase();
    if (/\.(jpe?g|png|gif|webp)$/.test(n)) return n.endsWith('.webp') ? 's' : 'i';
    if (/\.(m4a|mp3|opus)$/.test(n)) return 'a';
    if (/\.mp4$/.test(n)) return 'v';
    if (/\.(pdf|docx)$/.test(n)) return 'd';
    return null;
  }
  function valorMediaDesdeArchivo(tipo, nombre) {
    if (tipo === 'a' || tipo === 'v') return nombre.replace(/\.(m4a|mp3|opus|mp4)$/i, '');
    if (tipo === 'd') return nombre + '|' + nombre;
    return nombre;
  }

  async function guardarClaveConfig(client, clave, valor, own) {
    const res = await client.from('curso_config').upsert({
      clave,
      valor,
      updated_at: new Date().toISOString(),
      updated_by: emailOwn(own)
    }, { onConflict: 'clave' }).select('clave');
    verificarFilasAfectadas(res, 'la configuración «' + clave + '»');
  }

  async function leerConfigMapa(client) {
    const { data, error } = await client.from('curso_config').select('clave,valor');
    if (error) throw error;
    const mapa = {};
    (data || []).forEach((r) => { mapa[r.clave] = r.valor; });
    return mapa;
  }

  /* ===== Construir un registro de tema con valores originales ===== */
  function temaOriginal(n) {
    return {
      numero: n,
      titulo: TITULOS_ORIGINALES[n - 1] || ('Tema ' + n),
      texto: TXT_ORIGINALES[n] || null,
      mostrar_gif: !NOGIF_ORIGINALES[n],
      bloques_media: MEDIA_ORIGINALES[n] || [],
      visible: true,
      _desde_original: true
    };
  }

  function sanitizar(html) {
    if (window.CursoSanitizer && window.CursoSanitizer.sanitizarHTML) return window.CursoSanitizer.sanitizarHTML(html);
    return esc(html);
  }

  function campoMedia(el, items, onChange, client, status) {
    const mediaList = el('div', { class: 'media-list' });
    const selTipo = el('select', { class: 'inp' },
      el('option', { value: 'i' }, 'Imagen'),
      el('option', { value: 'a' }, 'Audio'),
      el('option', { value: 'v' }, 'Video'),
      el('option', { value: 's' }, 'Sticker'),
      el('option', { value: 'd' }, 'Documento'),
      el('option', { value: 'n' }, 'Nota'),
      el('option', { value: 'h' }, 'Bloque texto enriquecido')
    );
    const inVal = el('input', { type: 'text', class: 'inp', placeholder: 'archivo.jpg  o  archivo.pdf|Etiqueta  o  texto HTML' });
    const selBucket = el('select', { class: 'inp', style: 'max-width:260px;' }, el('option', { value: '' }, 'Elegir archivo existente de Storage…'));

    if (client) {
      client.storage.from('assets').list('', { limit: 300, sortBy: { column: 'name', order: 'asc' } }).then(({ data }) => {
        const archivos = (data || []).filter((x) => x.name && x.id && x.name !== '.emptyFolderPlaceholder' && !x.name.startsWith('_papelera/'));
        selBucket.replaceChildren(
          el('option', { value: '' }, 'Elegir de Storage (' + archivos.length + ')…'),
          ...archivos.map((x) => el('option', { value: x.name }, x.name))
        );
      }).catch(() => {});
      selBucket.addEventListener('change', () => {
        if (!selBucket.value) return;
        const n = selBucket.value;
        const tipo = tipoDesdeArchivo(n, '');
        if (!tipo) { status.className = 'notice is-bad'; status.textContent = 'Ese archivo no es de un tipo permitido en el curso.'; selBucket.value = ''; return; }
        selTipo.value = tipo;
        inVal.value = valorMediaDesdeArchivo(tipo, n);
      });
    }

    function pintar() {
      mediaList.replaceChildren(...items.map((m, i) => {
        const esObj = m && typeof m === 'object';
        const tipo = esObj ? (m.tipo || 'h') : String(m)[0];
        const val = esObj ? (tipo === 'h' ? (m.html || '') : (m.valor || '')) : String(m).slice(2);
        return el('div', { class: 'media-row' },
          el('span', { class: 'badge' }, TIPO_LABEL[tipo] || (tipo === 'h' ? 'HTML' : tipo)),
          el('span', { class: 'media-name', title: val }, val.slice(0, 120)),
          el('div', { class: 'media-actions' },
            i > 0 ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const t = items[i - 1]; items[i - 1] = items[i]; items[i] = t; pintar(); onChange(); } }, '↑') : null,
            i < items.length - 1 ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const t = items[i + 1]; items[i + 1] = items[i]; items[i] = t; pintar(); onChange(); } }, '↓') : null,
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
              const nuevo = prompt('Editar valor del bloque (' + tipo + '):', val);
              if (nuevo !== null) {
                const limpio = tipo === 'h' ? sanitizar(nuevo) : nuevo.trim();
                items[i] = esObj ? Object.assign({}, m, tipo === 'h' ? { html: limpio } : { valor: limpio }) : (tipo + ':' + limpio);
                pintar();
                onChange();
              }
            } }, 'Editar'),
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'color:#b3261e;', onclick: () => { if (confirm('¿Quitar este bloque?')) { items.splice(i, 1); pintar(); onChange(); } } }, 'Quitar')
          )
        );
      }));
    }
    pintar();
    return {
      items,
      pintar,
      nodo: el('div', null,
        mediaList,
        el('div', { class: 'toolbar' },
          selTipo, selBucket, inVal,
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
            const v = inVal.value.trim();
            if (!v) return;
            if (selTipo.value === 'h') items.push({ tipo: 'h', html: sanitizar('<p>' + esc(v) + '</p>'), estilo: {} });
            else items.push(selTipo.value + ':' + v);
            inVal.value = '';
            selBucket.value = '';
            pintar();
            onChange();
          } }, 'Agregar')
        )
      )
    };
  }

  function crearEditorWYSIWYG(el, htmlInicial, textoPlanoInicial) {
    const area = el('div', { class: 'wysiwyg-area', contenteditable: 'true' });
    if (htmlInicial) area.innerHTML = sanitizar(htmlInicial);
    else if (textoPlanoInicial) area.innerHTML = '<p>' + esc(textoPlanoInicial).replace(/\n/g, '<br>') + '</p>';

    const bar = el('div', { class: 'wysiwyg-bar' });
    const cmds = [
      ['N', 'bold', 'Negrita'], ['K', 'italic', 'Cursiva'], ['S', 'underline', 'Subrayado'],
      ['Izq', 'justifyLeft', 'Alinear izquierda'], ['Cen', 'justifyCenter', 'Centrar'], ['Der', 'justifyRight', 'Alinear derecha'],
      ['• Lista', 'insertUnorderedList', 'Viñetas'], ['1. Lista', 'insertOrderedList', 'Lista numerada'],
      ['Tx', 'removeFormat', 'Limpiar formato']
    ];
    cmds.forEach(([lbl, cmd, tit]) => {
      const b = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: tit }, lbl);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => document.execCommand(cmd, false, null));
      bar.append(b);
    });

    const colFg = el('input', { type: 'color', title: 'Color de texto', value: '#2b2118' });
    colFg.addEventListener('input', () => document.execCommand('foreColor', false, colFg.value));
    const colBg = el('input', { type: 'color', title: 'Color de resaltado', value: '#fff4cc' });
    colBg.addEventListener('input', () => document.execCommand('hiliteColor', false, colBg.value));

    const btnLink = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Insertar enlace' }, '🔗');
    btnLink.addEventListener('mousedown', (e) => e.preventDefault());
    btnLink.addEventListener('click', () => {
      const u = prompt('URL del enlace (https://...):', 'https://');
      if (u && /^(https?:|mailto:|tel:|#)/i.test(u.trim())) document.execCommand('createLink', false, u.trim());
    });

    bar.append(colFg, colBg, btnLink);
    return {
      nodo: el('div', null, bar, area),
      getHTML: () => sanitizar(area.innerHTML),
      getText: () => area.innerText.trim(),
      setContent: (h, txt) => {
        if (h) area.innerHTML = sanitizar(h);
        else if (txt) area.innerHTML = '<p>' + esc(txt).replace(/\n/g, '<br>') + '</p>';
        else area.innerHTML = '';
      }
    };
  }

  function zonaSubida(el, client, items, pintar, status, describirError) {
    const inp = el('input', { type: 'file', multiple: '', accept: '.jpg,.jpeg,.png,.webp,.gif,.m4a,.mp3,.opus,.mp4,.pdf,.docx' });
    inp.addEventListener('change', async () => {
      const files = Array.from(inp.files || []);
      inp.value = '';
      for (const file of files) {
        const nombre = file.name.replace(/[^\w.\-]+/g, '_');
        const invalido = validarArchivoSubida(file);
        if (invalido) {
          status.className = 'notice is-bad';
          status.textContent = invalido;
          return;
        }
        status.className = 'muted';
        status.textContent = 'Subiendo ' + nombre + '…';
        const { error } = await client.storage.from('assets').upload(nombre, file, { upsert: false, contentType: file.type || undefined });
        if (error) {
          status.className = 'notice is-bad';
          status.textContent = /already exists|duplicate|resource already/i.test(error.message || '')
            ? 'Ya existe un archivo llamado ' + nombre + ' en Storage. No se subió ni se agregó nada; renómbralo o elige el existente de la lista.'
            : describirError(error);
          return;
        }
        const tipo = tipoDesdeArchivo(nombre, file.type);
        items.push(tipo + ':' + valorMediaDesdeArchivo(tipo, nombre));
      }
      pintar();
      status.className = 'muted';
      status.textContent = files.length ? 'Archivo(s) listos. Pulsa Guardar para publicar el cambio en el curso.' : '';
    });
    return el('label', { class: 'upload' }, 'Subir archivo al bucket assets', inp);
  }

  // Guarda de fuente: solo se activa fuente_contenido='supabase' cuando
  // existen exactamente los 49 temas activos 1-49 (sin duplicados ni >49),
  // igual que exige index.html. Si no, el tema se guarda pero la fuente
  // no se activa, para no dejar el curso en error ni mezclar contenido.
  function esConjunto49TemasActivos(rows) {
    const activos = (Array.isArray(rows) ? rows : []).filter((r) => r && !r.eliminado_at);
    if (activos.length !== 49) return false;
    const vistos = new Set();
    for (const r of activos) {
      const n = Number(r.numero);
      if (!Number.isInteger(n) || n < 1 || n > 49 || vistos.has(n)) return false;
      vistos.add(n);
    }
    return vistos.size === 49;
  }

  async function verificar49TemasActivos(client) {
    const { data, error } = await client.from('curso_temas')
      .select('numero,eliminado_at')
      .order('numero', { ascending: true });
    if (error) throw error;
    const activos = (data || []).filter((r) => !r.eliminado_at);
    return { completo: esConjunto49TemasActivos(data), activos: activos.length };
  }

  async function guardarTema(client, tema, payload) {
    // Sin fallback silencioso: si falta una columna enriquecida se
    // lanza error de migración incompleta en vez de guardar perdiendo datos.
    const escribir = async (fn) => {
      const res = await fn(payload);
      verificarFilasAfectadas(res, 'el tema ' + payload.numero);
    };
    if (tema.id) {
      await escribir((p) => client.from('curso_temas').update(p).eq('id', tema.id).select('id,numero'));
      return;
    }
    const { data: ex, error: e1 } = await client.from('curso_temas').select('id').eq('numero', tema.numero).maybeSingle();
    if (e1) throw e1;
    if (ex && ex.id) {
      await escribir((p) => client.from('curso_temas').update(p).eq('id', ex.id).select('id,numero'));
    } else {
      if (Number(tema.numero) > 49) throw new Error('No se pueden crear temas con número mayor que 49; el curso tiene 49 temas.');
      await escribir((p) => client.from('curso_temas').insert([p]).select('id,numero'));
    }
  }

  async function render(box, ctx) {
    const { client, el, own, describirError } = ctx;
    if (!esEdgarSuperadmin(own)) {
      box.replaceChildren(el('h2', null, 'Editor de temas'), el('div', { class: 'notice' }, 'Solamente el superadministrador puede acceder al editor del curso.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' }, 'Cargando…');
    const contenido = el('div', { class: 'editor-wrap' });
    box.replaceChildren(
      el('h2', null, 'Editor del curso'),
      el('p', { class: 'lead' }, 'Administra INICIO, FIN, NOGIF, los 49 temas, CONTACTOS (tema 26) y el historial. También puedes editar visualmente directo sobre el curso.'),
      el('div', { class: 'toolbar' },
        el('a', { class: 'btn', href: 'index.html?editar=1', style: 'text-decoration:none;' }, '✏️ Abrir Editor Visual en la Página del Curso')
      ),
      status,
      contenido
    );

    let temasDB = [];
    let cfg = {};
    try {
      let res = await client.from('curso_temas')
        .select('*')
        .order('numero');
      if (res.error) throw res.error;
      temasDB = (res.data || []).filter((t) => !t.eliminado_at);
      try { cfg = await leerConfigMapa(client); } catch (_) { cfg = {}; }
    } catch (err) {
      const msg = String(err.message || '');
      if (/does not exist|PGRST205|not found/i.test(msg)) {
        status.className = 'notice';
        status.textContent = 'Falta ejecutar en Supabase los archivos sql/01_tablas_y_rls.sql, 02, 03 y 04. Mientras tanto se muestra el original en solo lectura.';
        pintarListaOriginal(contenido, el);
        return;
      }
      status.className = 'notice is-bad';
      status.textContent = describirError(err);
      return;
    }

    const mapaDB = {};
    temasDB.forEach((t) => { mapaDB[t.numero] = t; });
    const maxN = Math.max(49, ...temasDB.map((t) => t.numero), 0);
    status.textContent = temasDB.length + ' tema(s) en Supabase. Los que aún no están en la base usan el contenido original hasta que los guardes.';

    function volverLista() { render(box, ctx); }

    contenido.replaceChildren(
      panelPaginas(el, client, ctx, cfg, status, volverLista),
      panelContactos(el, client, ctx, cfg, status),
      el('div', { class: 'toolbar' },
        maxN < 49
          ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
              const n = maxN + 1;
              abrirEditor(temaOriginal(n), false, client, el, contenido, status, ctx, volverLista);
            } }, 'Añadir tema ' + (maxN + 1))
          : el('span', { class: 'muted' }, 'El curso tiene 49 temas; no se pueden crear temas con número mayor que 49.')
      ),
      listaTemas(el, mapaDB, maxN, client, contenido, status, ctx, volverLista)
    );
  }

  function pintarListaOriginal(contenido, el) {
    const filas = [];
    for (let n = 1; n <= 49; n++) {
      filas.push(el('div', { class: 'card media-row' }, el('strong', null, n + '. ' + (TITULOS_ORIGINALES[n - 1] || ('Tema ' + n)))));
    }
    contenido.replaceChildren(el('div', { class: 'stack' }, ...filas));
  }

  function listaTemas(el, mapaDB, maxN, client, contenido, status, ctx, volverLista) {
    const wrap = el('div', { class: 'stack' });
    for (let n = 1; n <= maxN; n++) {
      const tema = mapaDB[n] || temaOriginal(n);
      const enDB = !!mapaDB[n];
      wrap.append(el('div', { class: 'card media-row' },
        el('div', { class: 'grow' },
          el('strong', null, n + '. ' + tema.titulo),
          el('br', null),
          el('small', { class: 'muted' },
            (tema.visible === false ? 'Oculto · ' : '') +
            (tema.mostrar_gif === false ? 'NOGIF · ' : '') +
            (enDB ? ('En BD · ' + (tema.updated_by || '?') + ' · ' + fecha(tema.updated_at)) : 'Original (aún no guardado en BD)'))
        ),
        el('div', { class: 'media-actions' },
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => abrirEditor(tema, enDB, client, el, contenido, status, ctx, volverLista) }, 'Editar'),
          enDB ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => verHistorial(tema, client, el, contenido, status, ctx, volverLista) }, 'Historial') : null
        )
      ));
    }
    return wrap;
  }

  function panelPaginas(el, client, ctx, cfg, status, volverLista) {
    const { own, describirError } = ctx;
    const inicio = Array.isArray(cfg.inicio) ? cfg.inicio.slice() : INICIO_ORIGINAL.slice();
    const finTexto = typeof cfg.fin_texto === 'string' ? cfg.fin_texto : FIN_TEXTO_ORIGINAL;
    const finMedia = Array.isArray(cfg.fin_media) ? cfg.fin_media.slice() : FIN_MEDIA_ORIGINAL.slice();
    const inFin = el('textarea', { class: 'inp', rows: '8' });
    inFin.value = finTexto;
    const stIni = el('p', { class: 'muted', role: 'status' });
    const stFin = el('p', { class: 'muted', role: 'status' });
    const mediaIni = campoMedia(el, inicio, () => {}, client, stIni);
    const mediaFin = campoMedia(el, finMedia, () => {}, client, stFin);
    return el('div', { class: 'cards' },
      el('section', { class: 'card' },
        el('h3', null, 'INICIO'),
        el('p', { class: 'muted' }, 'Recursos de la portada del curso. NOGIF se controla en cada tema (casilla «Mostrar GIF»).'),
        mediaIni.nodo,
        zonaSubida(el, client, mediaIni.items, mediaIni.pintar, stIni, describirError),
        el('button', { type: 'button', class: 'btn', onclick: async () => {
          try {
            await guardarClaveConfig(client, 'inicio', mediaIni.items.slice(), own);
            stIni.textContent = 'INICIO guardado.';
          } catch (e) { stIni.className = 'notice is-bad'; stIni.textContent = describirError(e); }
        } }, 'Guardar INICIO'),
        stIni
      ),
      el('section', { class: 'card' },
        el('h3', null, 'FIN'),
        el('label', { class: 'lbl' }, 'Texto del comunicado'),
        inFin,
        el('div', { class: 'lbl' }, 'Audio u otros recursos de cierre'),
        mediaFin.nodo,
        zonaSubida(el, client, mediaFin.items, mediaFin.pintar, stFin, describirError),
        el('button', { type: 'button', class: 'btn', onclick: async () => {
          try {
            await guardarClaveConfig(client, 'fin_texto', inFin.value, own);
            await guardarClaveConfig(client, 'fin_media', mediaFin.items.slice(), own);
            stFin.textContent = 'FIN guardado.';
          } catch (e) { stFin.className = 'notice is-bad'; stFin.textContent = describirError(e); }
        } }, 'Guardar FIN'),
        stFin
      )
    );
  }

  function panelContactos(el, client, ctx, cfg, status) {
    const { own, describirError } = ctx;
    let grupos = Array.isArray(cfg.contactos)
      ? JSON.parse(JSON.stringify(cfg.contactos))
      : JSON.parse(JSON.stringify(CONTACTOS_ORIGINAL));
    const st = el('p', { class: 'muted', role: 'status' });
    const lista = el('div', { class: 'stack' });
    function pintar() {
      lista.replaceChildren(...grupos.map((g, gi) => {
        const inNivel = el('input', { class: 'inp', value: g.nivel });
        inNivel.addEventListener('input', () => { g.nivel = inNivel.value; });
        const personas = el('div', { class: 'stack' },
          ...(g.personas || []).map((p, pi) => {
            const nom = el('input', { class: 'inp', value: p.nombre, placeholder: 'Nombre' });
            const wa = el('input', { class: 'inp', value: p.whatsapp, placeholder: 'WhatsApp sin +' });
            nom.addEventListener('input', () => { p.nombre = nom.value; });
            wa.addEventListener('input', () => { p.whatsapp = wa.value.replace(/\D/g, ''); });
            return el('div', { class: 'toolbar' }, nom, wa, el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { g.personas.splice(pi, 1); pintar(); } }, 'Quitar'));
          })
        );
        return el('div', { class: 'card' },
          el('div', { class: 'toolbar' }, inNivel, el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { grupos.splice(gi, 1); pintar(); } }, 'Quitar nivel')),
          personas,
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { g.personas.push({ nombre: '', whatsapp: '' }); pintar(); } }, 'Añadir persona')
        );
      }));
    }
    pintar();
    return el('section', { class: 'card' },
      el('h3', null, 'Tema 26 · CONTACTOS'),
      el('p', { class: 'muted' }, 'Responsables de cuestionarios. Se muestran en el tema 26 de la vista de los administradores.'),
      lista,
      el('div', { class: 'toolbar' },
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { grupos.push({ nivel: 'NIVEL', personas: [] }); pintar(); } }, 'Añadir nivel'),
        el('button', { type: 'button', class: 'btn', onclick: async () => {
          try {
            await guardarClaveConfig(client, 'contactos', grupos, own);
            st.className = 'muted';
            st.textContent = 'CONTACTOS guardados.';
          } catch (e) { st.className = 'notice is-bad'; st.textContent = describirError(e); }
        } }, 'Guardar CONTACTOS')
      ),
      st
    );
  }

  function abrirEditor(temaOrig, enDB, client, el, contenido, statusGlobal, ctx, volverLista) {
    const { describirError, own } = ctx;
    const tema = JSON.parse(JSON.stringify(temaOrig));
    // Bloques 'html:...' y campos titulo_html/html_especial no se editan
    // en este panel: se conservan tal cual al guardar (ver payload).
    const bloquesOriginales = Array.isArray(tema.bloques_media) ? tema.bloques_media.slice() : [];
    let preservarHtml = true;
    let mediaItems = mediaSinHtml(tema.bloques_media);
    const statusEd = el('p', { class: 'muted', role: 'status' });
    const inTitulo = el('input', { type: 'text', class: 'inp', value: tema.titulo || '' });
    const wysiwygTxt = crearEditorWYSIWYG(el, tema.texto_html || '', tema.texto || '');
    const chkGif = el('input', { type: 'checkbox' });
    chkGif.checked = tema.mostrar_gif !== false;
    const chkVisible = el('input', { type: 'checkbox' });
    chkVisible.checked = tema.visible !== false;
    const inBgCard = el('input', { type: 'color', value: (tema.estilos && tema.estilos.backgroundColor) || '#ffffff' });
    const inFgCard = el('input', { type: 'color', value: (tema.estilos && tema.estilos.color) || '#2b2118' });
    let usarEstilosCard = !!(tema.estilos && (tema.estilos.backgroundColor || tema.estilos.color));
    const chkEstilos = el('input', { type: 'checkbox', checked: usarEstilosCard });
    let estilosDesactivados = false;
    chkEstilos.addEventListener('change', () => { usarEstilosCard = chkEstilos.checked; estilosDesactivados = !chkEstilos.checked; });

    const media = campoMedia(el, mediaItems, () => {}, client, statusEd);
    mediaItems = media.items;

    const prevBox = el('div', { class: 'preview', hidden: '' });
    const btnPrev = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
      const vis = prevBox.hasAttribute('hidden');
      if (vis) prevBox.removeAttribute('hidden'); else prevBox.setAttribute('hidden', '');
      btnPrev.textContent = vis ? 'Ocultar vista previa' : 'Vista previa';
      if (vis) {
        const htmlTxt = wysiwygTxt.getHTML();
        prevBox.innerHTML = '<h3>Tema ' + tema.numero + ': ' + esc(inTitulo.value) + '</h3>' +
          (htmlTxt ? '<div class="txt">' + htmlTxt + '</div>' : '') +
          mediaItems.map((m) => '<div><code>' + esc(typeof m === 'object' ? JSON.stringify(m) : m) + '</code></div>').join('');
      }
    } }, 'Vista previa');

    contenido.replaceChildren(
      el('div', { class: 'toolbar' },
        el('button', { type: 'button', class: 'btn btn-ghost', onclick: volverLista }, '← Volver'),
        el('h3', { class: 'grow' }, 'Editando tema ' + tema.numero),
        btnPrev,
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
          const orig = temaOriginal(tema.numero);
          inTitulo.value = orig.titulo;
          wysiwygTxt.setContent('', orig.texto || '');
          chkGif.checked = orig.mostrar_gif;
          chkEstilos.checked = false; usarEstilosCard = false;
          preservarHtml = false;
          mediaItems.splice(0, mediaItems.length, ...mediaSinHtml(orig.bloques_media));
          media.pintar();
          statusEd.textContent = 'Original cargado en el editor. Pulsa Guardar para confirmarlo en Supabase.';
        } }, 'Restaurar original')
      ),
      el('div', { class: 'card' },
        el('label', { class: 'lbl' }, 'Título'), inTitulo,
        el('label', { class: 'lbl' }, 'Texto enriquecido del tema (WYSIWYG)'), wysiwygTxt.nodo,
        el('div', { class: 'toolbar' },
          el('label', null, chkGif, ' Mostrar GIF (desmarcar = NOGIF)'),
          el('label', null, chkVisible, ' Visible para administradores'),
          el('label', null, chkEstilos, ' Personalizar colores: '),
          el('label', null, 'Fondo ', inBgCard),
          el('label', null, 'Texto ', inFgCard)
        )
      ),
      el('div', { class: 'card' },
        el('h3', null, 'Recursos multimedia y bloques'),
        el('p', { class: 'muted' }, 'Elige de Storage o sube un archivo nuevo. Formato: i:imagen · a:audio · v:video · s:sticker · d:doc|Etiqueta · n:Nota'),
        media.nodo,
        zonaSubida(el, client, mediaItems, media.pintar, statusEd, describirError)
      ),
      prevBox,
      el('div', { class: 'toolbar' },
        el('button', { type: 'button', class: 'btn', onclick: async () => {
          const titulo = inTitulo.value.trim();
          if (!titulo) { statusEd.className = 'notice is-bad'; statusEd.textContent = 'El título no puede estar vacío.'; return; }
          const htmlLimpio = wysiwygTxt.getHTML();
          const textoPlano = wysiwygTxt.getText();
          // Reinsertar los bloques 'html:...' originales en su posición
          // relativa; los demás bloques salen de la lista editada en orden.
          let bloquesGuardar = mediaItems.slice();
          if (preservarHtml && bloquesOriginales.some(esMediaHtml)) {
            const editados = mediaItems.slice();
            bloquesGuardar = [];
            bloquesOriginales.forEach((m) => {
              if (esMediaHtml(m)) bloquesGuardar.push(m);
              else if (editados.length) bloquesGuardar.push(editados.shift());
            });
            while (editados.length) bloquesGuardar.push(editados.shift());
          }
          const payload = {
            numero: tema.numero,
            titulo,
            titulo_html: preservarHtml ? (tema.titulo_html || null) : null,
            texto: textoPlano || null,
            texto_html: textoPlano ? htmlLimpio : null,
            estilos: usarEstilosCard ? Object.assign({}, preservarHtml ? (tema.estilos || {}) : {}, { backgroundColor: inBgCard.value, color: inFgCard.value }) : (preservarHtml && !estilosDesactivados ? (tema.estilos || {}) : {}),
            html_especial: preservarHtml ? (tema.html_especial || null) : null,
            mostrar_gif: chkGif.checked,
            bloques_media: bloquesGuardar,
            visible: chkVisible.checked,
            updated_by: emailOwn(own),
            updated_at: new Date().toISOString(),
            eliminado_at: null
          };
          try {
            await guardarTema(client, tema, payload);
            let verificacion = null;
            try { verificacion = await verificar49TemasActivos(client); } catch (_) { verificacion = null; }
            if (verificacion && verificacion.completo) {
              await guardarClaveConfig(client, 'fuente_contenido', 'supabase', own);
              statusEd.className = 'muted';
              statusEd.textContent = '✓ Guardado en Supabase. Los administradores lo verán al recargar el curso.';
            } else {
              statusEd.className = 'notice';
              statusEd.textContent = '✓ Tema guardado en Supabase, pero NO se activó la fuente de contenido: aún no existen los 49 temas activos 1-49 en la base'
                + (verificacion ? ' (hay ' + verificacion.activos + ' activo(s))' : ' (no se pudo verificar el conteo)')
                + '. El curso seguirá mostrando el contenido local hasta completar la migración/semilla de los 49 temas.';
            }
            statusGlobal.textContent = 'Tema ' + tema.numero + ' guardado.';
          } catch (err) {
            statusEd.className = 'notice is-bad';
            statusEd.textContent = describirError(err);
          }
        } }, 'Guardar en Supabase'),
        statusEd
      )
    );
  }

  async function verHistorial(tema, client, el, contenido, status, ctx, volverLista) {
    const { describirError } = ctx;
    const statusH = el('p', { class: 'muted', role: 'status' }, 'Cargando historial…');
    const historialBox = el('div', null);
    contenido.replaceChildren(
      el('h3', null, 'Historial · Tema ' + tema.numero),
      el('button', { type: 'button', class: 'btn btn-ghost', onclick: volverLista }, '← Volver'),
      statusH,
      historialBox
    );
    try {
      const { data, error } = await client.from('curso_historial')
        .select('id,accion,estado_anterior,estado_nuevo,usuario_email,created_at')
        .eq('tabla', 'curso_temas')
        .eq('registro_id', String(tema.id))
        .order('created_at', { ascending: false })
        .limit(40);
      if (error) throw error;
      const filas = data || [];
      if (!filas.length) { statusH.textContent = 'Sin historial todavía para este tema.'; return; }
      statusH.textContent = filas.length + ' versión(es). Restaurar aplica la instantánea de esa fila.';
      historialBox.replaceChildren(el('div', { class: 'tablewrap' }, el('table', { class: 'tabla' },
        el('thead', null, el('tr', null, ...['Fecha', 'Acción', 'Usuario', ''].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', null, ...filas.map((f, i) => el('tr', null,
          el('td', { 'data-label': 'Fecha' }, fecha(f.created_at)),
          el('td', { 'data-label': 'Acción' }, f.accion),
          el('td', { 'data-label': 'Usuario' }, f.usuario_email || '—'),
          el('td', { 'data-label': '' }, (i === 0 && !f.estado_anterior) ? el('em', { class: 'muted' }, 'actual') :
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => restaurarVersion(f, tema, client, statusH, ctx, volverLista, i === 0) }, i === 0 ? 'Deshacer último' : 'Restaurar'))
        )))
      )));
    } catch (err) {
      statusH.className = 'notice is-bad';
      statusH.textContent = describirError(err);
    }
  }

  async function restaurarVersion(entrada, tema, client, statusH, ctx, volverLista, usarAnterior) {
    const { describirError, own } = ctx;
    const snap = usarAnterior ? entrada.estado_anterior : (entrada.estado_nuevo || entrada.estado_anterior);
    if (!snap) { alert('Esta entrada no tiene instantánea.'); return; }
    if (!confirm('¿Restaurar la versión del ' + fecha(entrada.created_at) + '?')) return;
    try {
      await guardarTema(client, tema, {
        numero: tema.numero,
        titulo: snap.titulo,
        titulo_html: snap.titulo_html || null,
        texto: snap.texto || null,
        texto_html: snap.texto_html || null,
        estilos: snap.estilos || {},
        html_especial: snap.html_especial || null,
        mostrar_gif: snap.mostrar_gif !== false,
        bloques_media: snap.bloques_media || [],
        visible: snap.visible !== false,
        updated_by: emailOwn(own) + ' (restauración)',
        updated_at: new Date().toISOString()
      });
      statusH.textContent = 'Versión restaurada.';
      volverLista();
    } catch (err) { alert(describirError(err)); }
  }

  window.AdminEditorTemas = { render, _esConjunto49TemasActivos: esConjunto49TemasActivos };
})();
