/* admin/wysiwyg_curso.js — Editor visual WYSIWYG directo sobre la página del curso.
 * Se carga EXCLUSIVAMENTE cuando el usuario autenticado es el superadministrador.
 * La seguridad real se aplica en Supabase mediante RLS (es_superadmin()).
 */
(function () {
  'use strict';

  if (window.CursoWYSIWYG) return;

  let activo = false;
  let vistaAlumno = false;
  let seleccion = null; // { zona, numero, idx, tipo, el }
  let portapapeles = null; // bloque copiado o cortado
  let pilaDeshacer = []; // snapshots locales de CURSO_ESTADO
  let pendientes = { temas: new Set(), config: new Set() };
  let hostUI = null;
  let modalUI = null;
  let guardando = false;
  let ultimoEditable = null;
  let ultimaSeleccionRange = null;
  let listenerSelInstalado = false;

  function capturarSeleccionEditable() {
    if (!activo || vistaAlumno) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const nodo = range.commonAncestorContainer.nodeType === 1
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement;
    const ed = nodo && nodo.closest ? nodo.closest('[contenteditable="true"]') : null;
    if (ed) {
      ultimoEditable = ed;
      ultimaSeleccionRange = range.cloneRange();
    }
  }

  function restaurarSeleccionEditable() {
    if (!ultimoEditable || !ultimoEditable.isConnected || !ultimaSeleccionRange) return false;
    try {
      ultimoEditable.focus();
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(ultimaSeleccionRange);
      return true;
    } catch (_) {
      return false;
    }
  }

  function instalarListenerSeleccion() {
    if (listenerSelInstalado) return;
    listenerSelInstalado = true;
    document.addEventListener('selectionchange', capturarSeleccionEditable);
    document.addEventListener('paste', manejarPaste);
    window.addEventListener('beforeunload', (e) => {
      if (activo && totalPendientes() > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  function escaparTextoPaste(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\r\n|\r|\n/g, '<br>');
  }
  function htmlPasteSeguro(html, texto) {
    if (html && String(html).trim()) {
      try { return app().sanitizarHTML(html); } catch (_) { /* cae a texto plano */ }
    }
    return escaparTextoPaste(texto);
  }
  function manejarPaste(e) {
    if (!activo || vistaAlumno) return;
    const t = e.target;
    const ed = t && t.closest ? t.closest('[contenteditable="true"]') : null;
    if (!ed) return;
    const cd = e.clipboardData;
    if (!cd) return;
    e.preventDefault();
    const html = htmlPasteSeguro(cd.getData('text/html'), cd.getData('text/plain'));
    if (!html) return;
    let insertado = false;
    try { insertado = document.execCommand('insertHTML', false, html); } catch (_) { insertado = false; }
    if (!insertado) {
      try { document.execCommand('insertText', false, cd.getData('text/plain') || ''); } catch (_) { /* sin inserción */ }
    }
    ed.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const app = () => window.CursoApp;
  const est = () => app().getEstado();
  const db = () => app().supabaseClient;
  const san = (h) => app().sanitizarHTML(h);

  // Lista blanca reproducible de subidas (misma en editor_temas.js).
  const SUBIDAS_PERMITIDAS = {
    jpg:  { mimes: ['image/jpeg'], maxMB: 15, tipos: ['i', 's'] },
    jpeg: { mimes: ['image/jpeg'], maxMB: 15, tipos: ['i', 's'] },
    png:  { mimes: ['image/png'], maxMB: 15, tipos: ['i', 's'] },
    webp: { mimes: ['image/webp'], maxMB: 15, tipos: ['i', 's'] },
    gif:  { mimes: ['image/gif'], maxMB: 15, tipos: ['i', 's'] },
    m4a:  { mimes: ['audio/mp4', 'audio/x-m4a', 'audio/m4a'], maxMB: 50, tipos: ['a'] },
    mp3:  { mimes: ['audio/mpeg'], maxMB: 50, tipos: ['a'] },
    opus: { mimes: ['audio/opus', 'audio/ogg'], maxMB: 50, tipos: ['a'] },
    mp4:  { mimes: ['video/mp4'], maxMB: 100, tipos: ['v'] },
    pdf:  { mimes: ['application/pdf'], maxMB: 25, tipos: ['d'] },
    docx: { mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], maxMB: 25, tipos: ['d'] }
  };
  function validarArchivoSubida(file, tipo) {
    const nombre = String((file && file.name) || '');
    const ext = (nombre.split('.').pop() || '').toLowerCase();
    const regla = SUBIDAS_PERMITIDAS[ext];
    if (!regla) return 'Tipo de archivo no permitido: .' + ext + '. Permitidos: jpg, jpeg, png, webp, gif, m4a, mp3, opus, mp4, pdf, docx.';
    if (tipo && regla.tipos.indexOf(tipo) === -1) return 'Un archivo .' + ext + ' no corresponde al tipo de bloque elegido.';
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

  /* ===== Inyectar estilos del editor (solo para superadmin) ===== */
  function inyectarEstilos() {
    if (document.getElementById('cw-wysiwyg-css')) return;
    const css = document.createElement('style');
    css.id = 'cw-wysiwyg-css';
    css.textContent = `
      body.cw-ed-on { padding-top: 108px; }
      body.cw-ed-on #bar { top: 108px; }
      @media (max-width: 760px) { body.cw-ed-on { padding-top: 148px; } body.cw-ed-on #bar { top: 148px; } }
      #cw-toolbar {
        position: fixed; top: 0; left: 0; right: 0; z-index: 99990;
        background: #1b2237; color: #f4f6fb; border-bottom: 2px solid #e5b457;
        box-shadow: 0 4px 18px rgba(0,0,0,.35); font: 13px/1.3 -apple-system, "Segoe UI", Roboto, sans-serif;
        padding: 6px 10px; display: flex; flex-direction: column; gap: 5px;
      }
      .cw-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
      .cw-sep { width: 1px; height: 20px; background: rgba(255,255,255,.22); margin: 0 3px; }
      .cw-btn {
        background: rgba(255,255,255,.1); color: #fff; border: 1px solid rgba(255,255,255,.18);
        border-radius: 6px; padding: 4px 8px; cursor: pointer; font-size: 12px; font-weight: 600;
        display: inline-flex; align-items: center; gap: 4px; min-height: 28px;
      }
      .cw-btn:hover { background: rgba(255,255,255,.22); }
      .cw-btn.pri { background: #2d7a4f; border-color: #46a36e; }
      .cw-btn.pri:hover { background: #23623e; }
      .cw-btn.warn { background: #9c5b12; border-color: #e5b457; }
      .cw-btn.dan { background: #8f2323; border-color: #c94a4a; }
      .cw-btn:disabled { opacity: .45; cursor: not-allowed; }
      .cw-sel {
        background: #27304d; color: #fff; border: 1px solid rgba(255,255,255,.22);
        border-radius: 6px; padding: 3px 6px; font-size: 12px; min-height: 28px;
      }
      .cw-col { width: 28px; height: 28px; padding: 1px; border: 1px solid rgba(255,255,255,.3); border-radius: 5px; background: transparent; cursor: pointer; }
      .cw-status { margin-left: auto; font-size: 12px; color: #f6d58e; white-space: nowrap; }
      body.cw-ed-on:not(.cw-preview) .cw-blk {
        position: relative; border: 1px dashed transparent; border-radius: 8px; transition: border-color .15s, background .15s; padding: 2px;
      }
      body.cw-ed-on:not(.cw-preview) .cw-blk:hover { border-color: rgba(138, 51, 36, .45); }
      body.cw-ed-on:not(.cw-preview) .cw-blk.cw-sel-blk { border: 2px solid #8a3324; background: rgba(229, 180, 87, .08); }
      body.cw-ed-on:not(.cw-preview) .card.cw-sel-card { outline: 2px solid #e5b457; outline-offset: 2px; }
      body.cw-ed-on:not(.cw-preview) [contenteditable="true"] {
        outline: 2px dashed #4285F4; border-radius: 6px; padding: 4px 6px; min-height: 24px; cursor: text;
      }
      .cw-card-bar {
        display: flex; flex-wrap: wrap; gap: 5px; align-items: center; justify-content: space-between;
        background: rgba(27,34,55,.07); border: 1px solid var(--ln); border-radius: 8px;
        padding: 5px 8px; margin: 6px 0 8px; font-size: 12px;
      }
      .cw-card-bar .cw-bmini {
        background: var(--sf); color: var(--ink); border: 1px solid var(--ln); border-radius: 6px;
        padding: 3px 8px; cursor: pointer; font-size: 12px; font-weight: 600;
      }
      .cw-card-bar .cw-bmini:hover { background: var(--ch); }
      .cw-modal-bg {
        position: fixed; inset: 0; z-index: 99999; background: rgba(0,0,0,.6);
        display: flex; align-items: center; justify-content: center; padding: 14px;
      }
      .cw-modal {
        background: var(--sf); color: var(--ink); border: 1px solid var(--ln); border-radius: 14px;
        max-width: 760px; width: 100%; max-height: 88vh; overflow: auto; padding: 18px;
        box-shadow: 0 12px 32px rgba(0,0,0,.45); font-family: -apple-system, "Segoe UI", Roboto, sans-serif;
      }
      .cw-modal h3 { margin: 0 0 8px; font-size: 1.2rem; }
      .cw-grid-files { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; margin-top: 10px; }
      .cw-file-card {
        border: 1px solid var(--ln); border-radius: 8px; padding: 8px; background: var(--ch);
        display: flex; flex-direction: column; gap: 5px; font-size: 12px; overflow-wrap: anywhere;
      }
      .cw-x { position:absolute; top:2px; right:2px; z-index:50; width:26px; height:26px; border-radius:50%; border:2px solid #fff; background:#c0392b; color:#fff; font-weight:900; cursor:pointer; line-height:1; box-shadow:0 2px 6px rgba(0,0,0,.35); }
      .cw-drag { position:absolute; top:2px; left:2px; z-index:50; padding:3px 7px; border-radius:6px; border:1px solid #fff; background:#1b2237; color:#fff; font-size:12px; cursor:grab; box-shadow:0 2px 6px rgba(0,0,0,.35); }
      body.cw-ed-on:not(.cw-preview) .cw-blk.cw-drop { outline:3px solid #2d7a4f; outline-offset:2px; }
      .cw-hidden-badge {
        display: inline-block; background: #9c2626; color: #fff; font-size: 11px; font-weight: 700;
        padding: 2px 8px; border-radius: 99px; margin-bottom: 6px;
      }
    `;
    document.head.appendChild(css);
  }

  /* ===== Instantáneas para Deshacer local ===== */
  function guardarInstantaneaLocal() {
    pilaDeshacer.push(JSON.stringify(est()));
    if (pilaDeshacer.length > 25) pilaDeshacer.shift();
    actualizarEstadoToolbar();
  }

  function deshacerLocal() {
    if (!pilaDeshacer.length) return;
    const snap = JSON.parse(pilaDeshacer.pop());
    const cur = est();
    const prevTemas = {};
    (cur.temas || []).forEach((t) => { prevTemas[t.numero] = JSON.stringify(t); });
    const prevCfg = {};
    const cfgMap = { inicio:'inicio', inicioHtml:'inicio_html', finTexto:'fin_texto', finHtml:'fin_html', finTitulo:'fin_titulo', finMedia:'fin_media', tituloCurso:'titulo_curso', subtituloCurso:'subtitulo_curso', estilosCurso:'estilos_curso', contactos:'contactos', contactosHtml:'contactos_html' };
    Object.keys(cfgMap).forEach((ck) => { prevCfg[ck] = JSON.stringify(cur[ck]); });
    Object.keys(cur).forEach((k) => { cur[k] = snap[k]; });
    pendientes.temas.clear();
    (cur.temas || []).forEach((t) => {
      if (prevTemas[t.numero] !== JSON.stringify(t)) pendientes.temas.add(t.numero);
    });
    Object.keys(cfgMap).forEach((ck) => {
      if (prevCfg[ck] !== JSON.stringify(cur[ck])) pendientes.config.add(cfgMap[ck]);
    });
    seleccion = null;
    app().renderizarCurso();
    enlazarEdicionEnDOM();
    actualizarEstadoToolbar('Cambio deshecho localmente (recuerda guardar si quieres aplicarlo).');
  }

  function marcarTemaSucio(num) {
    pendientes.temas.add(Number(num));
    actualizarEstadoToolbar();
  }
  function marcarConfigSucia(clave) {
    pendientes.config.add(clave);
    actualizarEstadoToolbar();
  }

  function totalPendientes() {
    return pendientes.temas.size + pendientes.config.size;
  }

  function actualizarEstadoToolbar(msg) {
    if (!hostUI) return;
    const lbl = hostUI.querySelector('#cw-lbl-status');
    const btnGuardar = hostUI.querySelector('#cw-btn-guardar');
    const btnUndo = hostUI.querySelector('#cw-btn-deshacer');
    const btnPegar = hostUI.querySelector('#cw-btn-pegar');
    const n = totalPendientes();
    if (btnGuardar) {
      btnGuardar.textContent = guardando ? 'Guardando…' : (n ? '💾 Guardar cambios (' + n + ')' : '💾 Guardado');
      btnGuardar.disabled = guardando || n === 0;
    }
    if (btnUndo) btnUndo.disabled = pilaDeshacer.length === 0;
    if (btnPegar) btnPegar.disabled = !portapapeles;
    if (lbl) {
      if (msg) lbl.textContent = msg;
      else if (n > 0) lbl.textContent = n + ' sección(es) sin guardar';
      else lbl.textContent = 'Listo · Selecciona cualquier texto, título o bloque';
    }
  }

  /* ===== Utilidades de bloques ===== */
  function getListaZona(zona, numero) {
    const s = est();
    if (zona === 'inicio') return s.inicio;
    if (zona === 'fin') return s.finMedia;
    const t = s.temas.find((x) => x.numero === Number(numero));
    return t ? t.bloques_media : null;
  }

  function getTema(numero) {
    return est().temas.find((x) => x.numero === Number(numero)) || null;
  }

  function tipoDeBloque(b) {
    if (b && typeof b === 'object') return b.tipo || 'h';
    const str = String(b || '');
    return str[0] || 'n';
  }

  function valorDeBloque(b) {
    if (b && typeof b === 'object') return b.tipo === 'h' ? (b.html || '') : (b.valor || '');
    return String(b || '').slice(2);
  }

  function crearBloque(tipo, valor, estilo) {
    if (tipo === 'h') {
      return { tipo: 'h', html: san(valor || '<p>Escribe aquí tu texto...</p>'), estilo: estilo || {} };
    }
    if (estilo && Object.keys(estilo).length) {
      return { tipo, valor, estilo };
    }
    return tipo + ':' + valor;
  }

  function ejecutarComandoTexto(cmd, val) {
    restaurarSeleccionEditable();
    document.execCommand(cmd, false, val || null);
    capturarSeleccionEditable();
    sincronizarEditableActivo();
  }

  function sincronizarEditableActivo() {
    const active = (document.activeElement && document.activeElement.getAttribute('contenteditable') === 'true')
      ? document.activeElement
      : ultimoEditable;
    if (active && active.getAttribute('contenteditable') === 'true') {
      active.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  /* ===== Construir barra de herramientas WYSIWYG ===== */
  function construirToolbar() {
    if (hostUI) hostUI.remove();
    hostUI = document.createElement('div');
    hostUI.id = 'cw-toolbar';
    hostUI.innerHTML = `
      <div class="cw-row">
        <strong>✏️ Editor Visual</strong>
        <select class="cw-sel" id="cw-font" title="Tipo de letra">
          <option value="">Fuente</option>
          <option value="-apple-system, 'Segoe UI', Roboto, Arial, sans-serif">Sistema</option>
          <option value="Palatino, Georgia, serif">Serif (Clásica)</option>
          <option value="Arial, sans-serif">Arial</option>
          <option value="Verdana, sans-serif">Verdana</option>
          <option value="'Times New Roman', serif">Times New Roman</option>
          <option value="'Courier New', monospace">Monospace</option>
        </select>
        <select class="cw-sel" id="cw-size" title="Tamaño de texto">
          <option value="">Tamaño</option>
          <option value="12px">Muy pequeño (12px)</option>
          <option value="14px">Pequeño (14px)</option>
          <option value="16px">Normal (16px)</option>
          <option value="19px">Mediano (19px)</option>
          <option value="22px">Grande (22px)</option>
          <option value="26px">Título (26px)</option>
          <option value="32px">Gigante (32px)</option>
        </select>
        <button type="button" class="cw-btn" data-cmd="bold" title="Negrita"><b>N</b></button>
        <button type="button" class="cw-btn" data-cmd="italic" title="Cursiva"><i>K</i></button>
        <button type="button" class="cw-btn" data-cmd="underline" title="Subrayado"><u>S</u></button>
        <button type="button" class="cw-btn" data-cmd="strikeThrough" title="Tachado"><s>T</s></button>
        <label title="Color de texto" style="display:inline-flex;align-items:center;gap:2px;font-size:11px;">A
          <input type="color" class="cw-col" id="cw-fg" value="#2b2118">
        </label>
        <label title="Color de fondo (resaltado o tarjeta)" style="display:inline-flex;align-items:center;gap:2px;font-size:11px;">Fondo
          <input type="color" class="cw-col" id="cw-bg" value="#f3ead9">
        </label>
        <button type="button" class="cw-btn" data-cmd="justifyLeft" title="Alinear izquierda">⬅</button>
        <button type="button" class="cw-btn" data-cmd="justifyCenter" title="Centrar">⬌</button>
        <button type="button" class="cw-btn" data-cmd="justifyRight" title="Alinear derecha">➡</button>
        <button type="button" class="cw-btn" data-cmd="insertUnorderedList" title="Lista con viñetas">• Lista</button>
        <button type="button" class="cw-btn" data-cmd="insertOrderedList" title="Lista numerada">1. Lista</button>
        <button type="button" class="cw-btn" id="cw-btn-link" title="Insertar o quitar enlace">🔗 Enlace</button>
        <button type="button" class="cw-btn" data-cmd="removeFormat" title="Limpiar formato">Tx</button>
        <span class="cw-status" id="cw-lbl-status">Listo</span>
      </div>
      <div class="cw-row">
        <button type="button" class="cw-btn" id="cw-add-texto">+ Texto</button>
        <button type="button" class="cw-btn" id="cw-add-nota">+ Nota</button>
        <button type="button" class="cw-btn" id="cw-add-img">+ Imagen</button>
        <button type="button" class="cw-btn" id="cw-add-aud">+ Audio</button>
        <button type="button" class="cw-btn" id="cw-add-vid">+ Video</button>
        <button type="button" class="cw-btn" id="cw-add-doc">+ Doc</button>
        <button type="button" class="cw-btn" id="cw-add-tema">+ Nuevo Tema</button>
        <span class="cw-sep"></span>
        <button type="button" class="cw-btn" id="cw-btn-copiar" title="Copiar elemento seleccionado">📋 Copiar</button>
        <button type="button" class="cw-btn" id="cw-btn-cortar" title="Cortar elemento seleccionado">✂️ Cortar</button>
        <button type="button" class="cw-btn" id="cw-btn-pegar" title="Pegar después del elemento seleccionado" disabled>📥 Pegar</button>
        <button type="button" class="cw-btn" id="cw-btn-subir" title="Mover arriba">⬆️</button>
        <button type="button" class="cw-btn" id="cw-btn-bajar" title="Mover abajo">⬇️</button>
        <button type="button" class="cw-btn" id="cw-btn-reemp" title="Reemplazar archivo o estilo del seleccionado">🔄 Reemplazar / Estilo</button>
        <button type="button" class="cw-btn dan" id="cw-btn-elim" title="Eliminar elemento seleccionado">🗑️</button>
        <span class="cw-sep"></span>
        <button type="button" class="cw-btn" id="cw-btn-deshacer" disabled>↩️ Deshacer</button>
        <button type="button" class="cw-btn" id="cw-btn-hist">🕒 Historial</button>
        <button type="button" class="cw-btn warn" id="cw-btn-prev">👁️ Vista alumno</button>
        <button type="button" class="cw-btn pri" id="cw-btn-guardar" disabled>💾 Guardado</button>
        <a class="cw-btn" href="admin.html" style="text-decoration:none;">⚙️ Panel</a>
        <button type="button" class="cw-btn" id="cw-btn-salir">✖ Salir</button>
      </div>
    `;
    document.body.appendChild(hostUI);

    // Prevent losing selection in contenteditable when clicking toolbar buttons
    hostUI.querySelectorAll('button[data-cmd]').forEach((b) => {
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => ejecutarComandoTexto(b.getAttribute('data-cmd')));
    });

    hostUI.querySelector('#cw-font').addEventListener('change', (e) => {
      const f = e.target.value;
      if (!f) return;
      aplicarEstiloASeleccionTextoOCard('fontFamily', f, 'fontName', f);
      e.target.value = '';
    });

    hostUI.querySelector('#cw-size').addEventListener('change', (e) => {
      const sz = e.target.value;
      if (!sz) return;
      aplicarEstiloATextoOElemento('fontSize', sz);
      e.target.value = '';
    });

    hostUI.querySelector('#cw-fg').addEventListener('input', (e) => {
      aplicarEstiloASeleccionTextoOCard('color', e.target.value, 'foreColor', e.target.value);
    });

    hostUI.querySelector('#cw-bg').addEventListener('input', (e) => {
      aplicarEstiloASeleccionTextoOCard('backgroundColor', e.target.value, 'hiliteColor', e.target.value);
    });

    hostUI.querySelector('#cw-btn-link').addEventListener('mousedown', (e) => e.preventDefault());
    hostUI.querySelector('#cw-btn-link').addEventListener('click', () => {
      const url = prompt('Introduce la dirección del enlace (https://... o mailto:...):', 'https://');
      if (!url) return;
      const segura = app().urlSegura ? app().urlSegura(url) : (/^(https?:|mailto:|tel:|#)/i.test(url.trim()) ? url.trim() : '');
      if (!segura) { alert('Enlace no válido. Debe comenzar con https://, http://, mailto: o tel:.'); return; }
      ejecutarComandoTexto('createLink', segura);
    });

    hostUI.querySelector('#cw-add-texto').addEventListener('click', () => insertarNuevoBloque('h'));
    hostUI.querySelector('#cw-add-nota').addEventListener('click', () => insertarNuevoBloque('n'));
    hostUI.querySelector('#cw-add-img').addEventListener('click', () => abrirSelectorArchivo('i'));
    hostUI.querySelector('#cw-add-aud').addEventListener('click', () => abrirSelectorArchivo('a'));
    hostUI.querySelector('#cw-add-vid').addEventListener('click', () => abrirSelectorArchivo('v'));
    hostUI.querySelector('#cw-add-doc').addEventListener('click', () => abrirSelectorArchivo('d'));
    hostUI.querySelector('#cw-add-tema').addEventListener('click', crearNuevoTema);

    hostUI.querySelector('#cw-btn-copiar').addEventListener('click', () => copiarCortarSeleccion(false));
    hostUI.querySelector('#cw-btn-cortar').addEventListener('click', () => copiarCortarSeleccion(true));
    hostUI.querySelector('#cw-btn-pegar').addEventListener('click', pegarBloque);
    hostUI.querySelector('#cw-btn-subir').addEventListener('click', () => moverBloque(-1));
    hostUI.querySelector('#cw-btn-bajar').addEventListener('click', () => moverBloque(1));
    hostUI.querySelector('#cw-btn-reemp').addEventListener('click', reemplazarOEstilarSeleccion);
    hostUI.querySelector('#cw-btn-elim').addEventListener('click', eliminarSeleccion);

    hostUI.querySelector('#cw-btn-deshacer').addEventListener('click', deshacerLocal);
    hostUI.querySelector('#cw-btn-hist').addEventListener('click', abrirModalHistorial);
    hostUI.querySelector('#cw-btn-prev').addEventListener('click', toggleVistaAlumno);
    hostUI.querySelector('#cw-btn-guardar').addEventListener('click', guardarTodoEnSupabase);
    hostUI.querySelector('#cw-btn-salir').addEventListener('click', desactivar);
  }

  function aplicarEstiloASeleccionTextoOCard(cssProp, cssVal, execCmd, execVal) {
    restaurarSeleccionEditable();
    const sel = window.getSelection();
    const active = document.activeElement;
    if (active && active.getAttribute('contenteditable') === 'true' && sel && !sel.isCollapsed) {
      ejecutarComandoTexto(execCmd, execVal);
      return;
    }
    aplicarEstiloATextoOElemento(cssProp, cssVal);
  }

  function aplicarEstiloATextoOElemento(cssProp, cssVal) {
    restaurarSeleccionEditable();
    const sel = window.getSelection();
    const active = document.activeElement;
    if (active && active.getAttribute('contenteditable') === 'true' && sel && !sel.isCollapsed && sel.rangeCount) {
      guardarInstantaneaLocal();
      const range = sel.getRangeAt(0);
      const span = document.createElement('span');
      span.style[cssProp] = cssVal;
      try {
        span.appendChild(range.extractContents());
        range.insertNode(span);
        sel.removeAllRanges();
        const nr = document.createRange();
        nr.selectNodeContents(span);
        sel.addRange(nr);
        capturarSeleccionEditable();
        sincronizarEditableActivo();
        return;
      } catch (_) {}
    }

    if (!seleccion) {
      alert('Selecciona primero un texto, un bloque o una tarjeta del curso.');
      return;
    }
    guardarInstantaneaLocal();

    if (seleccion.idx !== null && seleccion.idx !== undefined) {
      const lista = getListaZona(seleccion.zona, seleccion.numero);
      if (!lista || !lista[seleccion.idx]) return;
      let blk = lista[seleccion.idx];
      if (typeof blk === 'string') {
        const tipo = blk[0];
        if (tipo === 'h') blk = { tipo: 'h', html: blk.slice(2), estilo: {} };
        else blk = { tipo, valor: blk.slice(2), estilo: {} };
      }
      blk.estilo = blk.estilo || {};
      blk.estilo[cssProp] = cssVal;
      lista[seleccion.idx] = blk;
      if (seleccion.zona === 'tema') marcarTemaSucio(seleccion.numero);
      else marcarConfigSucia(seleccion.zona === 'inicio' ? 'inicio' : 'fin_media');
      app().renderizarCurso();
      enlazarEdicionEnDOM();
      return;
    }

    if (seleccion.zona === 'tema' && seleccion.numero) {
      const t = getTema(seleccion.numero);
      if (!t) return;
      t.estilos = t.estilos || {};
      t.estilos[cssProp] = cssVal;
      marcarTemaSucio(t.numero);
      app().renderizarCurso();
      enlazarEdicionEnDOM();
      return;
    }

    if (seleccion.zona === 'header') {
      est().estilosCurso = est().estilosCurso || {};
      est().estilosCurso[cssProp] = cssVal;
      marcarConfigSucia('estilos_curso');
      app().renderizarCurso();
      enlazarEdicionEnDOM();
    }
  }

  /* ===== Enlazar edición directa en el DOM renderizado ===== */
  function enlazarEdicionEnDOM() {
    if (!activo || vistaAlumno) return;

    // 1. Header editable (título y subtítulo del curso)
    const topEl = document.getElementById('top');
    if (topEl) {
      const h1 = topEl.querySelector('h1');
      const p = topEl.querySelector('p');
      if (h1) {
        h1.setAttribute('contenteditable', 'true');
        h1.addEventListener('focus', () => { seleccion = { zona: 'header' }; });
        h1.addEventListener('input', () => {
          est().tituloCurso = san(h1.innerHTML);
          marcarConfigSucia('titulo_curso');
        });
      }
      if (p) {
        p.setAttribute('contenteditable', 'true');
        p.addEventListener('focus', () => { seleccion = { zona: 'header' }; });
        p.addEventListener('input', () => {
          est().subtituloCurso = san(p.innerHTML);
          marcarConfigSucia('subtitulo_curso');
        });
      }
    }

    // 2. Sección INICIO
    const iniEl = document.getElementById('ini');
    if (iniEl) {
      const bar = crearBarraSeccion('Portada · INICIO', 'inicio', null);
      iniEl.prepend(bar);
      let richIni = iniEl.querySelector('#cw-ini-rich');
      if (!richIni) {
        richIni = document.createElement('div');
        richIni.id = 'cw-ini-rich';
        richIni.className = 'rich-blk';
        richIni.innerHTML = est().inicioHtml ? san(est().inicioHtml) : '';
        bar.after(richIni);
      }
      richIni.setAttribute('contenteditable', 'true');
      richIni.dataset.placeholder = 'Texto opcional de bienvenida (haz clic para escribir)…';
      richIni.addEventListener('focus', () => { seleccion = { zona: 'inicio', numero: null, idx: null }; });
      richIni.addEventListener('input', () => {
        est().inicioHtml = richIni.innerText.trim() ? san(richIni.innerHTML) : '';
        marcarConfigSucia('inicio_html');
      });
    }

    // 3. Sección FIN
    const finEl = document.getElementById('fin');
    if (finEl) {
      finEl.prepend(crearBarraSeccion('Cierre · FIN', 'fin', null));
      const finTxt = finEl.querySelector('.txt');
      if (finTxt) {
        finTxt.setAttribute('contenteditable', 'true');
        finTxt.addEventListener('focus', () => { seleccion = { zona: 'fin', numero: null, idx: null }; });
        finTxt.addEventListener('input', () => {
          est().finHtml = finTxt.innerText.trim() ? san(finTxt.innerHTML) : '';
          est().finTexto = finTxt.innerText;
          marcarConfigSucia('fin_html');
          marcarConfigSucia('fin_texto');
        });
      }
      const finH2 = finEl.querySelector('h2');
      if (finH2) {
        finH2.setAttribute('contenteditable', 'true');
        finH2.addEventListener('focus', () => { seleccion = { zona: 'fin', numero: null, idx: null }; });
        finH2.addEventListener('input', () => {
          est().finTitulo = finH2.textContent.trim();
          marcarConfigSucia('fin_titulo');
        });
      }
    }

    // 4. Tarjetas de cada Tema
    document.querySelectorAll('#pts section.card').forEach((sec) => {
      const m = /^p(\d+)$/.exec(sec.id);
      if (!m) return;
      const num = Number(m[1]);
      const tema = getTema(num);
      if (!tema) return;

      sec.addEventListener('click', (e) => {
        if (!e.target.closest('.cw-blk')) {
          seleccionarCard(sec, 'tema', num);
        }
      });

      const hd = sec.querySelector('.hd');
      const bar = crearBarraSeccion('Tema ' + num, 'tema', num, tema);
      if (hd) hd.after(bar); else sec.prepend(bar);

      if (tema.visible === false) {
        const badge = document.createElement('span');
        badge.className = 'cw-hidden-badge';
        badge.textContent = '👁️ Oculto para alumnos';
        bar.after(badge);
      }

      const h2 = sec.querySelector('h2');
      if (h2) {
        h2.setAttribute('contenteditable', 'true');
        h2.addEventListener('focus', () => { seleccionarCard(sec, 'tema', num); });
        h2.addEventListener('input', () => {
          tema.titulo_html = san(h2.innerHTML);
          tema.titulo = h2.textContent.trim() || ('Tema ' + num);
          marcarTemaSucio(num);
        });
      }

      const txt = sec.querySelector('.txt');
      if (txt) {
        txt.setAttribute('contenteditable', 'true');
        txt.addEventListener('focus', () => { seleccionarCard(sec, 'tema', num); });
        txt.addEventListener('input', () => {
          const vacio = txt.innerText.trim() === '';
          tema.texto_html = vacio ? null : san(txt.innerHTML);
          tema.texto = vacio ? null : txt.innerText.trim();
          marcarTemaSucio(num);
        });
      }
    });

    // 5. Bloques individuales (.cw-blk)
    document.querySelectorAll('.cw-blk').forEach((blkEl) => {
      const zona = blkEl.dataset.zona;
      const numero = blkEl.dataset.numero ? Number(blkEl.dataset.numero) : null;
      const idx = Number(blkEl.dataset.idx);
      const lista = getListaZona(zona, numero);
      const item = lista && lista[idx];
      const tipo = tipoDeBloque(item);

      blkEl.addEventListener('click', (e) => {
        e.stopPropagation();
        seleccionarBloqueDOM(blkEl, zona, numero, idx, tipo);
      });
      const btnX = document.createElement('button');
      btnX.type = 'button'; btnX.className = 'cw-x'; btnX.textContent = '✕';
      btnX.title = 'Eliminar este elemento';
      btnX.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault();
        seleccion = { zona, numero, idx, tipo, el: blkEl }; eliminarSeleccion(); });
      blkEl.appendChild(btnX);
      const drag = document.createElement('span');
      drag.className = 'cw-drag'; drag.textContent = '⠿ Arrastrar'; drag.draggable = true;
      drag.title = 'Arrastra para cambiar la posición';
      drag.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify({ zona, numero, idx }));
        e.dataTransfer.effectAllowed = 'move';
      });
      blkEl.appendChild(drag);
      blkEl.addEventListener('dragover', (e) => { e.preventDefault(); blkEl.classList.add('cw-drop'); });
      blkEl.addEventListener('dragleave', () => blkEl.classList.remove('cw-drop'));
      blkEl.addEventListener('drop', (e) => {
        e.preventDefault(); blkEl.classList.remove('cw-drop');
        let origen; try { origen = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (_) { return; }
        if (!origen || origen.zona !== zona || (origen.numero || null) !== (numero || null) || origen.idx === idx) return;
        const listaD = getListaZona(zona, numero); if (!listaD) return;
        guardarInstantaneaLocal();
        const movido = listaD.splice(origen.idx, 1)[0];
        listaD.splice(idx, 0, movido);
        seleccion = { zona, numero, idx, tipo: tipoDeBloque(movido) };
        if (zona === 'tema') marcarTemaSucio(numero);
        else marcarConfigSucia(zona === 'inicio' ? 'inicio' : 'fin_media');
        app().renderizarCurso(); enlazarEdicionEnDOM();
        actualizarEstadoToolbar('Elemento movido. Guarda los cambios para conservar la nueva posición.');
      });

      if (tipo === 'h' || tipo === 'n') {
        const editable = blkEl.querySelector('.rich-blk, .nt') || blkEl;
        editable.setAttribute('contenteditable', 'true');
        editable.addEventListener('focus', () => seleccionarBloqueDOM(blkEl, zona, numero, idx, tipo));
        editable.addEventListener('input', () => {
          if (!lista) return;
          if (tipo === 'n') {
            const val = editable.textContent;
            lista[idx] = (typeof lista[idx] === 'object') ? Object.assign({}, lista[idx], { valor: val }) : ('n:' + val);
          } else {
            const clean = san(editable.innerHTML);
            lista[idx] = (typeof lista[idx] === 'object') ? Object.assign({}, lista[idx], { html: clean }) : ('h:' + clean);
          }
          if (zona === 'tema') marcarTemaSucio(numero);
          else marcarConfigSucia(zona === 'inicio' ? 'inicio' : 'fin_media');
        });
      }
    });

    // Restaurar resaltado visual si había una selección activa
    if (seleccion) {
      if (seleccion.idx !== null && seleccion.idx !== undefined) {
        const selQ = '.cw-blk[data-zona="' + seleccion.zona + '"]' +
          (seleccion.numero ? '[data-numero="' + seleccion.numero + '"]' : '') +
          '[data-idx="' + seleccion.idx + '"]';
        const blkMatch = document.querySelector(selQ);
        if (blkMatch) { blkMatch.classList.add('cw-sel-blk'); seleccion.el = blkMatch; }
      } else if (seleccion.zona === 'tema' && seleccion.numero) {
        const secMatch = document.getElementById('p' + seleccion.numero);
        if (secMatch) { secMatch.classList.add('cw-sel-card'); seleccion.el = secMatch; }
      }
    }
  }

  function crearBarraSeccion(etiqueta, zona, numero, tema) {
    const bar = document.createElement('div');
    bar.className = 'cw-card-bar';
    const titulo = document.createElement('span');
    titulo.innerHTML = '<strong>' + app().esc(etiqueta) + '</strong>';
    const acc = document.createElement('div');
    acc.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';

    if (zona === 'tema' && tema) {
      const btnGif = miniBtn(tema.mostrar_gif ? '🎬 GIF: Sí' : '🎬 GIF: No', () => {
        guardarInstantaneaLocal();
        tema.mostrar_gif = !tema.mostrar_gif;
        marcarTemaSucio(numero);
        app().renderizarCurso();
        enlazarEdicionEnDOM();
      });
      const btnVis = miniBtn(tema.visible !== false ? '👁️ Visible' : '🚫 Oculto', () => {
        guardarInstantaneaLocal();
        tema.visible = !(tema.visible !== false);
        marcarTemaSucio(numero);
        app().renderizarCurso();
        enlazarEdicionEnDOM();
      });
      const btnTxt = miniBtn(tema.texto || tema.texto_html ? '✏️ Texto' : '+ Texto base', () => {
        if (!tema.texto && !tema.texto_html) {
          guardarInstantaneaLocal();
          tema.texto = 'Escribe aquí el texto del tema...';
          tema.texto_html = '<p>Escribe aquí el texto del tema...</p>';
          marcarTemaSucio(numero);
          app().renderizarCurso();
          enlazarEdicionEnDOM();
        }
        const elTxt = document.querySelector('#p' + numero + ' .txt');
        if (elTxt) elTxt.focus();
      });
      acc.append(btnGif, btnVis, btnTxt);

      if (numero === 26) {
        acc.append(miniBtn('📞 Editar Contactos (Tema 26)', abrirModalContactos));
      }
      if (numero > 49) {
        acc.append(miniBtn('🗑️ Borrar tema', () => eliminarTema(numero)));
      }
    }

    const btnSel = miniBtn('Seleccionar sección', () => {
      const sec = zona === 'tema' ? document.getElementById('p' + numero) : document.getElementById(zona === 'inicio' ? 'ini' : 'fin');
      seleccionarCard(sec, zona, numero);
    });
    acc.prepend(btnSel);
    bar.append(titulo, acc);
    return bar;
  }

  function miniBtn(txt, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cw-bmini';
    b.textContent = txt;
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    return b;
  }

  function limpiarMarcasSeleccion() {
    document.querySelectorAll('.cw-sel-blk').forEach((x) => x.classList.remove('cw-sel-blk'));
    document.querySelectorAll('.cw-sel-card').forEach((x) => x.classList.remove('cw-sel-card'));
  }

  function seleccionarCard(sec, zona, numero) {
    limpiarMarcasSeleccion();
    if (sec) sec.classList.add('cw-sel-card');
    seleccion = { zona, numero, idx: null, tipo: 'card', el: sec };
    actualizarEstadoToolbar('Seleccionado: ' + (zona === 'tema' ? 'Tema ' + numero : zona.toUpperCase()));
  }

  function seleccionarBloqueDOM(blkEl, zona, numero, idx, tipo) {
    limpiarMarcasSeleccion();
    blkEl.classList.add('cw-sel-blk');
    seleccion = { zona, numero, idx, tipo, el: blkEl };
    actualizarEstadoToolbar('Bloque seleccionado (' + tipo.toUpperCase() + ') en ' + (zona === 'tema' ? 'Tema ' + numero : zona.toUpperCase()));
  }

  /* ===== Operaciones con bloques ===== */
  function asegurarSeleccionZona() {
    if (seleccion && (seleccion.zona === 'tema' || seleccion.zona === 'inicio' || seleccion.zona === 'fin')) return seleccion;
    // Default al tema visible o tema 1
    return { zona: 'tema', numero: est().temas[0] ? est().temas[0].numero : 1, idx: null };
  }

  function insertarBloqueEnSeleccion(bloque) {
    const target = asegurarSeleccionZona();
    const lista = getListaZona(target.zona, target.numero);
    if (!lista) return;
    guardarInstantaneaLocal();
    if (target.idx !== null && target.idx !== undefined) {
      lista.splice(target.idx + 1, 0, bloque);
      seleccion = { zona: target.zona, numero: target.numero, idx: target.idx + 1, tipo: tipoDeBloque(bloque) };
    } else {
      lista.push(bloque);
      seleccion = { zona: target.zona, numero: target.numero, idx: lista.length - 1, tipo: tipoDeBloque(bloque) };
    }
    if (target.zona === 'tema') marcarTemaSucio(target.numero);
    else marcarConfigSucia(target.zona === 'inicio' ? 'inicio' : 'fin_media');
    app().renderizarCurso();
    enlazarEdicionEnDOM();
  }

  function insertarNuevoBloque(tipo) {
    if (tipo === 'h') {
      insertarBloqueEnSeleccion(crearBloque('h', '<p>Nuevo bloque de texto editable. Haz clic para escribir y dar formato.</p>'));
    } else if (tipo === 'n') {
      const txt = prompt('Escribe la nota destacada:', 'Nota importante...');
      if (txt) insertarBloqueEnSeleccion(crearBloque('n', txt));
    }
  }

  function copiarCortarSeleccion(cortar) {
    if (!seleccion || seleccion.idx === null || seleccion.idx === undefined) {
      alert('Haz clic primero sobre un elemento (texto, nota, imagen, audio, video o documento) para copiarlo o cortarlo.');
      return;
    }
    const lista = getListaZona(seleccion.zona, seleccion.numero);
    if (!lista || !lista[seleccion.idx]) return;
    portapapeles = JSON.parse(JSON.stringify(lista[seleccion.idx]));
    if (cortar) {
      guardarInstantaneaLocal();
      lista.splice(seleccion.idx, 1);
      if (seleccion.zona === 'tema') marcarTemaSucio(seleccion.numero);
      else marcarConfigSucia(seleccion.zona === 'inicio' ? 'inicio' : 'fin_media');
      seleccion = { zona: seleccion.zona, numero: seleccion.numero, idx: null };
      app().renderizarCurso();
      enlazarEdicionEnDOM();
    }
    actualizarEstadoToolbar(cortar ? 'Elemento cortado. Selecciona dónde pegarlo.' : 'Elemento copiado. Selecciona dónde pegarlo.');
  }

  function pegarBloque() {
    if (!portapapeles) return;
    insertarBloqueEnSeleccion(JSON.parse(JSON.stringify(portapapeles)));
    actualizarEstadoToolbar('Elemento pegado.');
  }

  function moverBloque(delta) {
    if (!seleccion || seleccion.idx === null || seleccion.idx === undefined) {
      alert('Selecciona primero un bloque para moverlo.');
      return;
    }
    const lista = getListaZona(seleccion.zona, seleccion.numero);
    if (!lista) return;
    const nuevoIdx = seleccion.idx + delta;
    if (nuevoIdx < 0 || nuevoIdx >= lista.length) return;
    guardarInstantaneaLocal();
    const tmp = lista[seleccion.idx];
    lista[seleccion.idx] = lista[nuevoIdx];
    lista[nuevoIdx] = tmp;
    seleccion.idx = nuevoIdx;
    if (seleccion.zona === 'tema') marcarTemaSucio(seleccion.numero);
    else marcarConfigSucia(seleccion.zona === 'inicio' ? 'inicio' : 'fin_media');
    app().renderizarCurso();
    enlazarEdicionEnDOM();
  }

  function eliminarSeleccion() {
    if (!seleccion || seleccion.idx === null || seleccion.idx === undefined) {
      alert('Selecciona primero el elemento que deseas eliminar.');
      return;
    }
    if (!confirm('¿Eliminar este elemento del curso? (Puedes deshacer antes de guardar, o restaurar desde Historial después).')) return;
    const lista = getListaZona(seleccion.zona, seleccion.numero);
    if (!lista) return;
    guardarInstantaneaLocal();
    lista.splice(seleccion.idx, 1);
    if (seleccion.zona === 'tema') marcarTemaSucio(seleccion.numero);
    else marcarConfigSucia(seleccion.zona === 'inicio' ? 'inicio' : 'fin_media');
    seleccion = { zona: seleccion.zona, numero: seleccion.numero, idx: null };
    app().renderizarCurso();
    enlazarEdicionEnDOM();
  }

  async function crearNuevoTema() {
    const maxExistente = est().temas.reduce((m, t) => Math.max(m, t.numero), 0);
    if (maxExistente >= 49) {
      alert('El curso tiene 49 temas; no se pueden crear temas con número mayor que 49.');
      return;
    }
    const titulo = prompt('Título del nuevo tema:', 'Nuevo tema del curso');
    if (!titulo || !titulo.trim()) return;
    guardarInstantaneaLocal();
    const s = est();
    const maxN = s.temas.reduce((m, t) => Math.max(m, t.numero), 0);
    const num = maxN + 1;
    s.temas.push({
      numero: num,
      titulo: titulo.trim(),
      titulo_html: null,
      texto: null,
      texto_html: null,
      mostrar_gif: true,
      bloques_media: [crearBloque('h', '<p>Contenido del nuevo tema ' + num + '.</p>')],
      estilos: {},
      visible: true
    });
    marcarTemaSucio(num);
    app().renderizarCurso();
    enlazarEdicionEnDOM();
    const nuevoEl = document.getElementById('p' + num);
    if (nuevoEl) nuevoEl.scrollIntoView({ behavior: 'smooth' });
  }

  async function eliminarTema(num) {
    if (!confirm('¿Mover el Tema ' + num + ' a la papelera de Supabase?')) return;
    try {
      verificarFilasAfectadas(await db().from('curso_temas').update({
        eliminado_at: new Date().toISOString(),
        eliminado_por: app().getUsuario().email
      }).eq('numero', num).select('id,numero'), 'el envío a papelera del tema ' + num);
      const s = est();
      s.temas = s.temas.filter((t) => t.numero !== num);
      pendientes.temas.delete(num);
      app().renderizarCurso();
      enlazarEdicionEnDOM();
      actualizarEstadoToolbar('Tema ' + num + ' movido a papelera.');
    } catch (e) {
      alert('No se pudo eliminar el tema: ' + (e.message || e));
    }
  }

  /* ===== Modal: selector, subida y reemplazo de archivos en Storage ===== */
  function abrirModal(titulo, buildBody) {
    if (modalUI) modalUI.remove();
    modalUI = document.createElement('div');
    modalUI.className = 'cw-modal-bg';
    const card = document.createElement('div');
    card.className = 'cw-modal';
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;';
    const h3 = document.createElement('h3');
    h3.textContent = titulo;
    const btnX = document.createElement('button');
    btnX.type = 'button';
    btnX.className = 'cw-bmini';
    btnX.textContent = '✕ Cerrar';
    btnX.onclick = () => { modalUI.remove(); modalUI = null; };
    head.append(h3, btnX);
    const body = document.createElement('div');
    card.append(head, body);
    modalUI.append(card);
    modalUI.addEventListener('click', (e) => { if (e.target === modalUI) { modalUI.remove(); modalUI = null; } });
    document.body.appendChild(modalUI);
    buildBody(body, () => { if (modalUI) { modalUI.remove(); modalUI = null; } });
  }

  function nombreSeguro(nombre) {
    return String(nombre || 'archivo').replace(/[^\w.\-]+/g, '_');
  }

  function valorDesdeArchivo(tipo, nombre) {
    if (tipo === 'a' || tipo === 'v') return nombre.replace(/\.(m4a|mp3|opus|mp4)$/i, '');
    if (tipo === 'd') {
      const et = prompt('Etiqueta visible para el documento:', nombre) || nombre;
      const soloDesc = confirm('¿Mostrar botón "Abrir" y "Descargar"?\nAceptar = Abrir y Descargar\nCancelar = Solo Descargar');
      return soloDesc ? (nombre + '|' + et) : (nombre + '|' + et + '|dl');
    }
    return nombre;
  }

  function filtrarPorTipo(nombre, tipo) {
    const n = nombre.toLowerCase();
    if (tipo === 'i' || tipo === 's') return /\.(jpe?g|png|gif|webp)$/i.test(n);
    if (tipo === 'a') return /\.(m4a|mp3|opus)$/i.test(n);
    if (tipo === 'v') return /\.mp4$/i.test(n);
    if (tipo === 'd') return /\.(pdf|docx)$/i.test(n);
    return true;
  }

  function abrirSelectorArchivo(tipo, reemplazarEn) {
    const nombresTipo = { i: 'Imagen', s: 'Sticker', a: 'Audio', v: 'Video', d: 'Documento' };
    const etiqueta = nombresTipo[tipo] || 'Archivo';
    abrirModal((reemplazarEn ? 'Reemplazar ' : 'Agregar ') + etiqueta, (body, cerrar) => {
      const st = document.createElement('p');
      st.style.cssText = 'color:var(--mu);font-size:13px;';
      st.textContent = 'Sube un archivo nuevo o elige uno que ya existe en el almacenamiento privado.';

      const inpUpload = document.createElement('input');
      inpUpload.type = 'file';
      inpUpload.accept = tipo === 'i' || tipo === 's' ? '.jpg,.jpeg,.png,.webp,.gif'
        : tipo === 'a' ? '.m4a,.mp3,.opus'
        : tipo === 'v' ? '.mp4'
        : '.pdf,.docx';
      inpUpload.style.cssText = 'margin:6px 0;';

      const chkSobrescribir = document.createElement('input');
      chkSobrescribir.type = 'checkbox';
      chkSobrescribir.checked = !!reemplazarEn;

      inpUpload.addEventListener('change', async () => {
        const file = inpUpload.files && inpUpload.files[0];
        if (!file) return;
        const invalido = validarArchivoSubida(file, tipo);
        if (invalido) {
          st.style.color = '#b3261e';
          st.textContent = invalido;
          return;
        }
        const nombre = nombreSeguro(file.name);
        st.textContent = 'Subiendo ' + nombre + ' a Storage…';
        try {
          const { error } = await db().storage.from('assets').upload(nombre, file, {
            upsert: chkSobrescribir.checked,
            contentType: file.type || undefined
          });
          if (error) throw error;
          await app().firmarUrlsAssets([nombre]);
          aplicarArchivoElegido(tipo, nombre, reemplazarEn);
          cerrar();
        } catch (e) {
          st.style.color = '#b3261e';
          st.textContent = 'Error al subir: ' + (e.message || e);
        }
      });

      const filtro = document.createElement('input');
      filtro.type = 'search';
      filtro.placeholder = 'Buscar archivo existente en assets…';
      filtro.style.cssText = 'width:100%;padding:8px;margin-top:10px;border:1px solid var(--ln);border-radius:8px;';

      const grid = document.createElement('div');
      grid.className = 'cw-grid-files';

      function pintarLista() {
        const q = filtro.value.trim().toLowerCase();
        const urls = app().getUrls();
        const archivos = app().getNombresAssets().filter((n) => filtrarPorTipo(n, tipo) && (!q || n.toLowerCase().includes(q)));
        grid.replaceChildren(...archivos.slice(0, 60).map((n) => {
          const card = document.createElement('div');
          card.className = 'cw-file-card';
          if ((tipo === 'i' || tipo === 's') && urls[n]) {
            const img = document.createElement('img');
            img.src = urls[n];
            img.style.cssText = 'max-height:90px;width:100%;object-fit:contain;margin:0;';
            card.append(img);
          }
          const span = document.createElement('span');
          span.textContent = n;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cw-bmini';
          btn.textContent = reemplazarEn ? 'Usar para reemplazar' : 'Insertar';
          btn.onclick = () => {
            aplicarArchivoElegido(tipo, n, reemplazarEn);
            cerrar();
          };
          card.append(span, btn);
          return card;
        }));
      }

      filtro.addEventListener('input', pintarLista);
      pintarLista();

      const lblUp = document.createElement('div');
      lblUp.style.cssText = 'border:1px dashed var(--ln);border-radius:10px;padding:10px;background:var(--ch);';
      const lblOver = document.createElement('label');
      lblOver.style.cssText = 'display:block;font-size:12px;margin-top:4px;';
      lblOver.append(chkSobrescribir, ' Permitir reemplazar si ya existe un archivo con el mismo nombre');
      lblUp.append(document.createTextNode('Subir archivo desde este dispositivo: '), inpUpload, lblOver);

      body.append(st, lblUp, filtro, grid);
    });
  }

  function aplicarArchivoElegido(tipo, nombreArchivo, reemplazarEn) {
    const val = valorDesdeArchivo(tipo, nombreArchivo);
    if (reemplazarEn) {
      const lista = getListaZona(reemplazarEn.zona, reemplazarEn.numero);
      if (!lista || lista[reemplazarEn.idx] === undefined) return;
      guardarInstantaneaLocal();
      const previo = lista[reemplazarEn.idx];
      lista[reemplazarEn.idx] = (typeof previo === 'object')
        ? Object.assign({}, previo, { tipo, valor: val })
        : (tipo + ':' + val);
      if (reemplazarEn.zona === 'tema') marcarTemaSucio(reemplazarEn.numero);
      else marcarConfigSucia(reemplazarEn.zona === 'inicio' ? 'inicio' : 'fin_media');
      app().renderizarCurso();
      enlazarEdicionEnDOM();
    } else {
      insertarBloqueEnSeleccion(crearBloque(tipo, val));
    }
  }

  function reemplazarOEstilarSeleccion() {
    if (!seleccion) {
      alert('Selecciona primero una tarjeta o un elemento del curso.');
      return;
    }
    if (seleccion.idx !== null && seleccion.idx !== undefined && ['i', 's', 'a', 'v', 'd'].includes(seleccion.tipo)) {
      abrirSelectorArchivo(seleccion.tipo, seleccion);
      return;
    }
    if (seleccion.tipo === 'card' && seleccion.zona === 'tema') {
      const tema = getTema(seleccion.numero);
      if (!tema) return;
      abrirModal('Estilo de tarjeta · Tema ' + tema.numero, (body, cerrar) => {
        const bg = document.createElement('input'); bg.type = 'color'; bg.value = (tema.estilos && tema.estilos.backgroundColor) || '#ffffff';
        const fg = document.createElement('input'); fg.type = 'color'; fg.value = (tema.estilos && tema.estilos.color) || '#2b2118';
        const btnAplicar = document.createElement('button');
        btnAplicar.type = 'button'; btnAplicar.className = 'cw-bmini'; btnAplicar.textContent = 'Aplicar estilos';
        const btnReset = document.createElement('button');
        btnReset.type = 'button'; btnReset.className = 'cw-bmini'; btnReset.textContent = 'Restaurar colores originales';
        btnAplicar.onclick = () => {
          guardarInstantaneaLocal();
          tema.estilos = Object.assign({}, tema.estilos, { backgroundColor: bg.value, color: fg.value });
          marcarTemaSucio(tema.numero);
          app().renderizarCurso(); enlazarEdicionEnDOM(); cerrar();
        };
        btnReset.onclick = () => {
          guardarInstantaneaLocal();
          tema.estilos = {};
          marcarTemaSucio(tema.numero);
          app().renderizarCurso(); enlazarEdicionEnDOM(); cerrar();
        };
        body.append(
          document.createTextNode('Fondo de tarjeta: '), bg,
          document.createElement('br'), document.createElement('br'),
          document.createTextNode('Color de texto: '), fg,
          document.createElement('br'), document.createElement('br'),
          btnAplicar, document.createTextNode(' '), btnReset
        );
      });
      return;
    }
    alert('Usa las herramientas de la barra superior (Fuente, Tamaño, Color, Fondo, Negrita, etc.) directamente sobre el texto seleccionado.');
  }

  /* ===== Modal especial Tema 26 (CONTACTOS) ===== */
  function abrirModalContactos() {
    const s = est();
    const grupos = JSON.parse(JSON.stringify(s.contactos || []));
    abrirModal('Tema 26 · Responsables de cuestionarios', (body, cerrar) => {
      const lista = document.createElement('div');
      function pintar() {
        lista.replaceChildren(...grupos.map((g, gi) => {
          const card = document.createElement('div');
          card.style.cssText = 'border:1px solid var(--ln);border-radius:10px;padding:10px;margin-bottom:8px;background:var(--ch);';
          const inNivel = document.createElement('input');
          inNivel.value = g.nivel || '';
          inNivel.placeholder = 'NIVEL';
          inNivel.oninput = () => { g.nivel = inNivel.value; };
          const btnDelG = miniBtn('Quitar nivel', () => { grupos.splice(gi, 1); pintar(); });
          card.append(inNivel, btnDelG);
          (g.personas || []).forEach((p, pi) => {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;';
            const nom = document.createElement('input'); nom.value = p.nombre || ''; nom.placeholder = 'Nombre'; nom.style.flex = '1';
            const wa = document.createElement('input'); wa.value = p.whatsapp || ''; wa.placeholder = 'WhatsApp sin +'; wa.style.flex = '1';
            nom.oninput = () => { p.nombre = nom.value; };
            wa.oninput = () => { p.whatsapp = wa.value.replace(/\D/g, ''); };
            row.append(nom, wa, miniBtn('Quitar', () => { g.personas.splice(pi, 1); pintar(); }));
            card.append(row);
          });
          card.append(miniBtn('+ Añadir persona', () => { g.personas = g.personas || []; g.personas.push({ nombre: '', whatsapp: '' }); pintar(); }));
          return card;
        }));
      }
      pintar();

      const lblHtml = document.createElement('p');
      lblHtml.style.cssText = 'font-size:12px;color:var(--mu);margin-top:10px;';
      lblHtml.textContent = 'HTML personalizado opcional (si lo dejas vacío se genera automáticamente con la lista de arriba):';
      const txtHtml = document.createElement('textarea');
      txtHtml.rows = 4;
      txtHtml.style.cssText = 'width:100%;font-family:monospace;font-size:12px;padding:6px;border:1px solid var(--ln);border-radius:8px;';
      txtHtml.value = s.contactosHtml || '';

      const btnOk = document.createElement('button');
      btnOk.type = 'button';
      btnOk.className = 'cw-btn pri';
      btnOk.textContent = 'Aplicar cambios al Tema 26';
      btnOk.onclick = () => {
        guardarInstantaneaLocal();
        s.contactos = grupos;
        s.contactosHtml = san(txtHtml.value.trim());
        marcarConfigSucia('contactos');
        marcarConfigSucia('contactos_html');
        app().renderizarCurso();
        enlazarEdicionEnDOM();
        cerrar();
      };

      body.append(lista, miniBtn('+ Añadir nivel', () => { grupos.push({ nivel: 'NIVEL', personas: [] }); pintar(); }), lblHtml, txtHtml, document.createElement('br'), btnOk);
    });
  }

  /* ===== Modal de Historial y Restauración desde Supabase ===== */
  async function abrirModalHistorial() {
    abrirModal('🕒 Historial de versiones y recuperación', async (body, cerrar) => {
      const st = document.createElement('p');
      st.textContent = 'Consultando historial y papelera en Supabase…';
      const cont = document.createElement('div');
      body.append(st, cont);
      try {
        const [resHist, resElim] = await Promise.all([
          db().from('curso_historial')
            .select('id,tabla,registro_id,accion,estado_anterior,estado_nuevo,usuario_email,created_at')
            .in('tabla', ['curso_temas', 'curso_config'])
            .order('created_at', { ascending: false })
            .limit(60),
          db().from('curso_temas')
            .select('*')
            .not('eliminado_at', 'is', null)
            .order('eliminado_at', { ascending: false })
            .limit(30)
        ]);
        if (resHist.error) throw resHist.error;
        const filas = resHist.data || [];
        const eliminados = (!resElim.error && resElim.data) ? resElim.data : [];

        if (!filas.length && !eliminados.length) {
          st.textContent = 'No hay versiones registradas todavía.';
          return;
        }
        st.textContent = 'Últimas ' + filas.length + ' modificaciones' +
          (eliminados.length ? (' · ' + eliminados.length + ' tema(s) en papelera') : '') + ':';

        const nodos = [];
        if (eliminados.length) {
          const hElim = document.createElement('h4');
          hElim.style.cssText = 'margin:6px 0;';
          hElim.textContent = 'Temas eliminados (Papelera)';
          nodos.push(hElim);
          eliminados.forEach((t) => {
            const row = document.createElement('div');
            row.style.cssText = 'border:1px solid #c94a4a;border-radius:8px;padding:8px 10px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;';
            const desc = document.createElement('div');
            desc.innerHTML = '<strong>Tema ' + app().esc(t.numero) + ': ' + app().esc(t.titulo || '') + '</strong>';
            const btnRec = miniBtn('♻️ Recuperar tema', async () => {
              if (!confirm('¿Recuperar el Tema ' + t.numero + '?')) return;
              try {
                verificarFilasAfectadas(await db().from('curso_temas').update({
                  eliminado_at: null,
                  eliminado_por: null,
                  updated_by: app().getUsuario().email + ' (recuperación)',
                  updated_at: new Date().toISOString()
                }).eq('id', t.id).select('id,numero'), 'la recuperación del tema ' + t.numero);
                await app().recargarDesdeSupabase();
                enlazarEdicionEnDOM();
                actualizarEstadoToolbar('✓ Tema ' + t.numero + ' recuperado.');
                cerrar();
              } catch (err) { alert('No se pudo recuperar: ' + (err.message || err)); }
            });
            row.append(desc, btnRec);
            nodos.push(row);
          });
        }

        filas.forEach((f) => {
          const row = document.createElement('div');
          row.style.cssText = 'border:1px solid var(--ln);border-radius:8px;padding:8px 10px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;';
          const snap = f.estado_anterior || f.estado_nuevo;
          const desc = document.createElement('div');
          const d = new Date(f.created_at);
          const fechaStr = isNaN(d) ? f.created_at : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
          let detalle = f.tabla;
          if (f.tabla === 'curso_temas' && snap) detalle = 'Tema ' + (snap.numero || '?') + ': ' + (snap.titulo || '');
          else if (f.tabla === 'curso_config') detalle = 'Configuración: ' + f.registro_id;
          desc.innerHTML = '<strong>' + app().esc(detalle) + '</strong><br><small style="color:var(--mu)">' +
            app().esc(f.accion + ' · ' + (f.usuario_email || 'sistema') + ' · ' + fechaStr) + '</small>';
          const btnRest = miniBtn(f.estado_anterior ? '↩️ Volver al estado anterior' : '↩️ Aplicar versión', async () => {
            if (!snap) return;
            if (!confirm('¿Restaurar "' + detalle + '" a esta versión?')) return;
            try {
              const email = app().getUsuario().email;
              if (f.tabla === 'curso_temas') {
                const payload = {
                  numero: snap.numero,
                  titulo: snap.titulo,
                  texto: snap.texto || null,
                  mostrar_gif: snap.mostrar_gif !== false,
                  bloques_media: snap.bloques_media || [],
                  visible: snap.visible !== false,
                  eliminado_at: null,
                  eliminado_por: null,
                  updated_by: email + ' (restauración)',
                  updated_at: new Date().toISOString()
                };
                const fullPayload = Object.assign({}, payload, {
                  titulo_html: snap.titulo_html || null,
                  texto_html: snap.texto_html || null,
                  estilos: snap.estilos || {},
                  html_especial: snap.html_especial || null
                });
                // Sin fallback silencioso: si falta una columna
                // enriquecida, error de migración incompleta.
                verificarFilasAfectadas(
                  await db().from('curso_temas').upsert(fullPayload, { onConflict: 'numero' }).select('id,numero'),
                  'la restauración del tema ' + snap.numero);
              } else if (f.tabla === 'curso_config') {
                verificarFilasAfectadas(await db().from('curso_config').upsert({
                  clave: snap.clave || f.registro_id,
                  valor: snap.valor,
                  updated_by: email + ' (restauración)',
                  updated_at: new Date().toISOString()
                }, { onConflict: 'clave' }).select('clave'), 'la restauración de la configuración');
              }
              await app().recargarDesdeSupabase();
              enlazarEdicionEnDOM();
              actualizarEstadoToolbar('✓ Versión restaurada desde el historial.');
              cerrar();
            } catch (err) { alert('No se pudo restaurar: ' + (err.message || err)); }
          });
          row.append(desc, btnRest);
          nodos.push(row);
        });
        cont.replaceChildren(...nodos);
      } catch (e) {
        st.style.color = '#b3261e';
        st.textContent = 'Error al consultar historial: ' + (e.message || e);
      }
    });
  }

  /* ===== Guardar todos los cambios pendientes en Supabase ===== */
  async function guardarTodoEnSupabase() {
    if (guardando || totalPendientes() === 0) return;
    guardando = true;
    actualizarEstadoToolbar('Guardando cambios en Supabase…');

    const s = est();
    const email = app().getUsuario().email;
    const ahora = new Date().toISOString();

    try {
      // 1. Guardar temas modificados
      const nums = Array.from(pendientes.temas);
      for (let i = 0; i < nums.length; i++) {
        const n = nums[i];
        const t = getTema(n);
        if (!t) continue;
        const basePayload = {
          numero: t.numero,
          titulo: (t.titulo || ('Tema ' + t.numero)).trim(),
          texto: t.texto || null,
          mostrar_gif: t.mostrar_gif !== false,
          bloques_media: Array.isArray(t.bloques_media) ? t.bloques_media : [],
          visible: t.visible !== false,
          eliminado_at: null,
          eliminado_por: null,
          updated_by: email,
          updated_at: ahora
        };
        const fullPayload = Object.assign({}, basePayload, {
          titulo_html: t.titulo_html ? san(t.titulo_html) : null,
          texto_html: t.texto_html ? san(t.texto_html) : null,
          estilos: app().sanitizarEstiloObj ? app().sanitizarEstiloObj(t.estilos || {}) : (t.estilos || {}),
          html_especial: t.html_especial || null
        });
        // Sin fallback silencioso: si falta una columna enriquecida,
        // error de migración incompleta y el tema sigue pendiente.
        verificarFilasAfectadas(
          await db().from('curso_temas').upsert(fullPayload, { onConflict: 'numero' }).select('id,numero'),
          'el tema ' + n);
        pendientes.temas.delete(n);
      }

      // 2. Guardar claves de configuración modificadas
      const mapaConfig = {
        titulo_curso: s.tituloCurso,
        subtitulo_curso: s.subtituloCurso,
        estilos_curso: s.estilosCurso || {},
        inicio: s.inicio,
        inicio_html: s.inicioHtml || '',
        fin_texto: s.finTexto,
        fin_html: s.finHtml || '',
        fin_titulo: s.finTitulo || 'Felicitación del subdirector',
        fin_media: s.finMedia,
        contactos: s.contactos,
        contactos_html: s.contactosHtml || ''
      };
      const claves = Array.from(pendientes.config);
      for (let j = 0; j < claves.length; j++) {
        const k = claves[j];
        if (!(k in mapaConfig)) { pendientes.config.delete(k); continue; }
        verificarFilasAfectadas(await db().from('curso_config').upsert({
          clave: k, valor: mapaConfig[k], updated_by: email, updated_at: ahora
        }, { onConflict: 'clave' }).select('clave'), 'la configuración «' + k + '»');
        pendientes.config.delete(k);
      }
      // fuente_contenido='supabase' se escribe AL FINAL, solo cuando
      // temas y demás configuración ya se guardaron y verificaron.
      if (claves.length || nums.length) {
        verificarFilasAfectadas(await db().from('curso_config').upsert({
          clave: 'fuente_contenido', valor: 'supabase', updated_by: email, updated_at: ahora
        }, { onConflict: 'clave' }).select('clave'), 'la configuración «fuente_contenido»');
      }

      guardando = false;
      actualizarEstadoToolbar('✓ Todos los cambios guardados en Supabase.');
    } catch (e) {
      guardando = false;
      alert('Error al guardar en Supabase: ' + (e.message || e));
      actualizarEstadoToolbar('Error al guardar.');
    }
  }

  function toggleVistaAlumno() {
    vistaAlumno = !vistaAlumno;
    document.body.classList.toggle('cw-preview', vistaAlumno);
    const btn = hostUI && hostUI.querySelector('#cw-btn-prev');
    if (btn) btn.textContent = vistaAlumno ? '✏️ Volver a editar' : '👁️ Vista alumno';
    app().renderizarCurso();
    if (!vistaAlumno) enlazarEdicionEnDOM();
  }

  function activar() {
    if (!app().getUsuario() || !app().getUsuario().esSuperadmin) return;
    if (activo) return;
    activo = true;
    vistaAlumno = false;
    instalarListenerSeleccion();
    inyectarEstilos();
    document.body.classList.add('cw-ed-on');
    construirToolbar();
    enlazarEdicionEnDOM();
    actualizarEstadoToolbar();
  }

  function desactivar(forzar) {
    if (!forzar && totalPendientes() > 0 && !confirm('Tienes cambios sin guardar. ¿Salir del editor sin guardar?')) return;
    activo = false;
    vistaAlumno = false;
    seleccion = null;
    document.body.classList.remove('cw-ed-on', 'cw-preview');
    if (hostUI) { hostUI.remove(); hostUI = null; }
    if (modalUI) { modalUI.remove(); modalUI = null; }
    app().renderizarCurso();
  }

  window.CursoWYSIWYG = { activar, desactivar, estaActivo: () => activo, _htmlPasteSeguro: htmlPasteSeguro, _escaparTextoPaste: escaparTextoPaste };
})();
