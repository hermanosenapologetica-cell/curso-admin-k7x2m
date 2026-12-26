/* admin/wysiwyg_curso.js — EDITOR INTEGRAL de toda la página del curso.
 * Se carga EXCLUSIVAMENTE para Edgar, superadministrador
 * (hermanosenapologetica@gmail.com + rol superadmin, verificado en
 * index.html y con RLS en Supabase).
 *
 * Todo elemento visible de la página (main y el selector de temas) es
 * seleccionable y editable directamente sobre la página: texto letra
 * por letra, cajas, columnas, secciones, imágenes, videos, audios,
 * botones, enlaces, colores, tamaños, posiciones y estructura.
 * Cada cambio se registra como una operación; al Guardar, las
 * operaciones se escriben en Supabase (curso_config /
 * editor_integral_v1) y se reaplican al dibujar el curso para Edgar
 * y para los alumnos. El historial de Supabase conserva versiones.
 */
(function () {
  'use strict';
  if (window.CursoWYSIWYG) return;

  const app = () => window.CursoApp;
  const db = () => app().supabaseClient;

  let activo = false;
  let vistaAlumno = false;
  let sel = null;
  let ops = [];
  let puntero = 0;
  let guardadoHasta = 0;
  let guardando = false;
  let editandoTexto = null;
  let toolbar = null, panel = null, miniBar = null, btnVolver = null, modal = null;

  const SUBIDAS = {
    jpg: ['image/jpeg', 15], jpeg: ['image/jpeg', 15], png: ['image/png', 15],
    webp: ['image/webp', 15], gif: ['image/gif', 15],
    m4a: ['audio/mp4', 50], mp3: ['audio/mpeg', 50], opus: ['audio/opus', 50],
    mp4: ['video/mp4', 100], pdf: ['application/pdf', 25],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 25]
  };

  function eid(el) { return el && el.getAttribute('data-eid'); }
  function porEid(id) { return id ? document.querySelector('[data-eid="' + id + '"]') : null; }
  function nuevoId() { return 'n' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function sucio() { return puntero !== guardadoHasta; }

  function estado(msg) {
    const e = document.getElementById('ei-estado');
    if (e) e.textContent = msg || (sucio() ? '● Cambios sin guardar' : '✓ Guardado en Supabase');
    const b = document.getElementById('ei-guardar');
    if (b) { b.disabled = !sucio() || guardando; b.textContent = guardando ? 'Guardando…' : '💾 Guardar cambios'; }
    const u = document.getElementById('ei-deshacer'); if (u) u.disabled = puntero <= 0;
    const r = document.getElementById('ei-rehacer'); if (r) r.disabled = puntero >= ops.length;
  }

  function registrar(op, coalescer) {
    ops = ops.slice(0, puntero);
    const ult = ops[ops.length - 1];
    if (coalescer && ult && ult.t === op.t && ult.id === op.id && (op.t === 'style' || op.t === 'bodyStyle')) {
      ops[ops.length - 1] = op;
    } else {
      ops.push(op);
    }
    puntero = ops.length;
    estado();
  }

  function sincronizarYRedibujar(idSeleccion) {
    app().setEditorIntegral({ v: 1, ops: ops.slice(0, puntero) });
    app().renderizarCurso();
    sel = null;
    if (idSeleccion) {
      const el = porEid(idSeleccion);
      if (el) seleccionar(el, false);
    }
    pintarPanel();
    estado();
  }

  function deshacer() { if (puntero > 0) { const id = eid(sel); puntero--; sincronizarYRedibujar(id); } }
  function rehacer() { if (puntero < ops.length) { const id = eid(sel); puntero++; sincronizarYRedibujar(id); } }

  async function guardar() {
    if (guardando || !sucio()) return;
    guardando = true; estado('Guardando en Supabase…');
    try {
      const valor = { v: 1, ops: ops.slice(0, puntero), actualizado: new Date().toISOString() };
      const res = await db().from('curso_config').upsert({
        clave: 'editor_integral_v1', valor: valor,
        updated_by: app().getUsuario().email, updated_at: new Date().toISOString()
      }, { onConflict: 'clave' }).select('clave');
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error('Supabase no afectó ninguna fila (revisa permisos).');
      const chk = await db().from('curso_config').select('valor').eq('clave', 'editor_integral_v1').single();
      if (chk.error) throw chk.error;
      const opsGuardadas = chk.data && chk.data.valor && chk.data.valor.ops;
      if (!Array.isArray(opsGuardadas) || opsGuardadas.length !== puntero) {
        throw new Error('La verificación de guardado no coincidió.');
      }
      guardadoHasta = puntero;
      app().setEditorIntegral(valor);
      estado('✓ Guardado y verificado en Supabase');
    } catch (e) {
      estado('⚠ Error al guardar');
      alert('No se pudo guardar en Supabase: ' + (e.message || e));
    } finally {
      guardando = false; estado();
    }
  }

  function seleccionar(el, pintar) {
    if (sel) sel.classList.remove('ei-sel');
    sel = el || null;
    if (sel) sel.classList.add('ei-sel');
    posicionarMiniBar();
    if (pintar !== false) pintarPanel();
  }

  function descripcion(el) {
    if (!el) return 'Nada seleccionado';
    let d = el.tagName.toLowerCase();
    if (el.id) d += '#' + el.id;
    if (el.className && typeof el.className === 'string') {
      const c = el.className.replace('ei-sel', '').trim().split(/\s+/).filter(Boolean).slice(0, 3);
      if (c.length) d += '.' + c.join('.');
    }
    const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (t) d += ' — “' + t + '”';
    return d;
  }

  function enPagina(el) {
    return el && (el.closest('main') || el.closest('#grid'));
  }

  function alHacerClic(e) {
    if (!activo || vistaAlumno) return;
    if (editandoTexto) {
      // Mientras se escribe, un clic dentro del texto solo mueve el cursor:
      // no debe activar el botón/enlace ni navegar a otra parte.
      if (editandoTexto.contains(e.target)) e.stopPropagation();
      return;
    }
    if (!enPagina(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    seleccionar(e.target);
  }
  function alDobleClic(e) {
    if (!activo || vistaAlumno || !enPagina(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    seleccionar(e.target);
    editarTexto();
  }

  function editarTexto() {
    if (!sel) return;
    if (/^(IMG|VIDEO|AUDIO|SOURCE|BR|HR)$/.test(sel.tagName)) {
      alert('Este elemento es multimedia. Usa «Sustituir archivo» o edita su estilo, tamaño y posición.');
      return;
    }
    editandoTexto = sel;
    sel.setAttribute('contenteditable', 'true');
    sel.classList.add('ei-editando');
    if (miniBar) miniBar.style.display = 'none';
    // Conservar el cursor donde hizo doble clic; si no hay cursor dentro,
    // colocarlo al final del texto.
    const seleccion = window.getSelection();
    const cursorDentro = seleccion && seleccion.rangeCount &&
      sel.contains(seleccion.getRangeAt(0).startContainer);
    sel.focus();
    if (!cursorDentro && seleccion) {
      const rango = document.createRange();
      rango.selectNodeContents(sel);
      rango.collapse(false);
      seleccion.removeAllRanges();
      seleccion.addRange(rango);
    }
    if (sel.scrollIntoView) sel.scrollIntoView({ block: 'center', behavior: 'smooth' });
    estado('✏️ Escribiendo: la caja resaltada es lo que editas · toca fuera para terminar');
    sel.addEventListener('blur', terminarTexto, { once: true });
  }
  function terminarTexto() {
    const el = editandoTexto; editandoTexto = null;
    if (!el) return;
    el.removeAttribute('contenteditable');
    el.classList.remove('ei-editando');
    const base = eid(el);
    el.querySelectorAll('*').forEach((h, i) => h.setAttribute('data-eid', base + '-c' + i));
    registrar({ t: 'html', id: base, html: el.innerHTML });
    seleccionar(el);
  }

  function aplicarEstilo(prop, valor) {
    if (!sel) return;
    if (valor === '' || valor === null) sel.style.removeProperty(prop);
    else sel.style.setProperty(prop, valor);
    registrar({ t: 'style', id: eid(sel), css: sel.getAttribute('style') || '' }, true);
    posicionarMiniBar();
  }

  function indiceEnPadre(el) { return Array.prototype.indexOf.call(el.parentElement.children, el); }

  function moverEnOrden(dir) {
    if (!sel || !sel.parentElement) return;
    const padre = sel.parentElement;
    const idx = indiceEnPadre(sel);
    const destino = idx + dir;
    if (destino < 0 || destino >= padre.children.length) return;
    const id = eid(sel);
    padre.insertBefore(sel, dir < 0 ? padre.children[destino] : padre.children[destino].nextSibling);
    registrar({ t: 'move', id: id, parent: eid(padre), index: indiceEnPadre(sel) });
    seleccionar(sel); if (sel.scrollIntoView) sel.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function duplicar() {
    if (!sel || !sel.parentElement) return;
    const id = eid(sel), nuevo = nuevoId();
    const clon = sel.cloneNode(true);
    clon.classList.remove('ei-sel');
    clon.setAttribute('data-eid', nuevo);
    clon.querySelectorAll('*').forEach((h, i) => h.setAttribute('data-eid', nuevo + '-' + i));
    sel.parentElement.insertBefore(clon, sel.nextSibling);
    registrar({ t: 'dup', id: id, newId: nuevo });
    seleccionar(clon);
  }

  function eliminar() {
    if (!sel) return;
    if (sel.tagName === 'MAIN' || sel.id === 'grid') { alert('La página completa no se elimina. Selecciona un elemento dentro de ella.'); return; }
    if (!confirm('¿Eliminar este elemento?\n' + descripcion(sel) + '\n(Puedes deshacer.)')) return;
    const id = eid(sel), padre = sel.parentElement;
    sel.remove(); sel = null;
    registrar({ t: 'remove', id: id });
    if (padre && enPagina(padre)) seleccionar(padre); else pintarPanel();
    posicionarMiniBar();
  }

  function insertarHTML(html) {
    if (!sel) { alert('Primero toca el elemento junto al cual quieres agregar.'); return; }
    const dentro = document.getElementById('ei-dentro') && document.getElementById('ei-dentro').checked;
    const tmp = document.createElement('div');
    tmp.innerHTML = app().sanitizarEditorHTML(html);
    const nodo = tmp.firstElementChild;
    if (!nodo) return;
    const id = nuevoId();
    nodo.setAttribute('data-eid', id);
    nodo.querySelectorAll('*').forEach((h, i) => h.setAttribute('data-eid', id + '-' + i));
    let padre, idx;
    if (dentro && !/^(IMG|VIDEO|AUDIO|BR|HR|SOURCE)$/.test(sel.tagName)) {
      padre = sel; idx = sel.children.length; sel.appendChild(nodo);
    } else {
      padre = sel.parentElement; idx = indiceEnPadre(sel) + 1;
      padre.insertBefore(nodo, sel.nextSibling);
    }
    registrar({ t: 'insert', parent: eid(padre), index: idx, id: id, html: nodo.outerHTML });
    seleccionar(nodo);
    if (nodo.scrollIntoView) nodo.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return nodo;
  }

  function elegirArchivo(accept, cb) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept;
    inp.onchange = () => { if (inp.files[0]) cb(inp.files[0]); };
    inp.click();
  }
  async function subirArchivo(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const regla = SUBIDAS[ext];
    if (!regla) throw new Error('Tipo no permitido: .' + ext + ' (jpg, png, webp, gif, m4a, mp3, opus, mp4, pdf, docx).');
    if (file.size > regla[1] * 1024 * 1024) throw new Error('Supera el máximo de ' + regla[1] + ' MB.');
    const nombre = 'ei-' + Date.now().toString(36) + '-' + file.name.replace(/[^\w.\-]+/g, '_');
    estado('Subiendo ' + nombre + '…');
    const { error } = await db().storage.from('assets').upload(nombre, file, { upsert: false, contentType: file.type || regla[0] });
    if (error) throw error;
    await app().firmarUrlsAssets([nombre]);
    estado();
    return nombre;
  }
  function agregarArchivo(tipo) {
    const accepts = { imagen: '.jpg,.jpeg,.png,.webp,.gif', audio: '.m4a,.mp3,.opus', video: '.mp4', doc: '.pdf,.docx' };
    elegirArchivo(accepts[tipo], async (file) => {
      try {
        const nombre = await subirArchivo(file);
        const url = app().getUrls()[nombre] || '';
        let html;
        if (tipo === 'imagen') html = '<img data-asset="' + nombre + '" alt="" style="max-width:100%">';
        else if (tipo === 'video') html = '<video data-asset="' + nombre + '" data-media-tipo="video" controls preload="metadata" playsinline style="width:100%"></video>';
        else if (tipo === 'audio') html = '<div class="au"><span>🎧</span><audio controls preload="metadata" data-media-tipo="audio"><source data-asset="' + nombre + '"></audio></div>';
        else html = '<div class="doc"><span>' + file.name.replace(/[<>&"]/g, '') + '</span><div><a class="b" target="_blank" rel="noopener" data-asset="' + nombre + '">Abrir</a></div></div>';
        const nodo = insertarHTML(html);
        if (nodo && url) {
          const m = nodo.matches('[data-asset]') ? nodo : nodo.querySelector('[data-asset]');
          if (m) { if (m.tagName === 'A') m.href = url; else m.src = url; if (m.tagName === 'SOURCE') nodo.querySelector('audio').load(); }
        }
      } catch (e) { alert('No se pudo agregar: ' + (e.message || e)); estado(); }
    });
  }
  function sustituirArchivo() {
    if (!sel) return;
    const esMedia = /^(IMG|VIDEO|AUDIO)$/.test(sel.tagName) || sel.querySelector('img,video,audio');
    if (!esMedia && sel.tagName !== 'A') { alert('Selecciona una imagen, video, audio o enlace para sustituirlo.'); return; }
    elegirArchivo('.jpg,.jpeg,.png,.webp,.gif,.m4a,.mp3,.opus,.mp4,.pdf,.docx', async (file) => {
      try {
        const nombre = await subirArchivo(file);
        const url = app().getUrls()[nombre] || '';
        let destino = sel;
        if (sel.tagName === 'AUDIO') destino = sel.querySelector('source') || sel;
        else if (!/^(IMG|VIDEO|A)$/.test(sel.tagName)) destino = sel.querySelector('img,video,a') || sel;
        destino.setAttribute('data-asset', nombre);
        registrar({ t: 'attr', id: eid(destino), name: 'data-asset', value: nombre });
        if (url) { if (destino.tagName === 'A') destino.href = url; else destino.src = url; }
        if (sel.tagName === 'AUDIO') sel.load();
        if (sel.tagName === 'VIDEO') sel.load();
        pintarPanel();
      } catch (e) { alert('No se pudo sustituir: ' + (e.message || e)); estado(); }
    });
  }

  async function abrirVersiones() {
    cerrarModal();
    modal = document.createElement('div'); modal.className = 'ei-modal-bg';
    modal.innerHTML = '<div class="ei-modal"><h3>🕒 Versiones guardadas</h3><p id="ei-ver-est">Consultando Supabase…</p><div id="ei-ver-lista"></div><button type="button" class="ei-btn" id="ei-ver-cerrar">Cerrar</button></div>';
    document.body.appendChild(modal);
    modal.querySelector('#ei-ver-cerrar').onclick = cerrarModal;
    modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModal(); });
    try {
      const res = await db().from('curso_historial')
        .select('id,accion,estado_anterior,estado_nuevo,usuario_email,created_at')
        .eq('tabla', 'curso_config').eq('registro_id', 'editor_integral_v1')
        .order('created_at', { ascending: false }).limit(30);
      if (res.error) throw res.error;
      const lista = modal.querySelector('#ei-ver-lista');
      const filas = res.data || [];
      modal.querySelector('#ei-ver-est').textContent = filas.length
        ? 'Cada guardado queda registrado. Restaurar aplica esa versión sobre la página; luego pulsa Guardar para fijarla.'
        : 'Todavía no hay versiones guardadas del editor integral.';
      filas.forEach((f) => {
        const row = document.createElement('div'); row.className = 'ei-ver-row';
        const fecha = new Date(f.created_at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
        const opsN = f.estado_nuevo && f.estado_nuevo.valor && Array.isArray(f.estado_nuevo.valor.ops) ? f.estado_nuevo.valor.ops.length : 0;
        row.innerHTML = '<div><strong>' + fecha + '</strong><br><small>' + opsN + ' edición(es) · ' + (f.usuario_email || '') + '</small></div>';
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ei-btn'; b.textContent = '↩️ Restaurar';
        b.onclick = () => {
          const v = f.estado_nuevo && f.estado_nuevo.valor;
          if (!v || !Array.isArray(v.ops)) return;
          if (!confirm('¿Restaurar la versión del ' + fecha + '?')) return;
          ops = JSON.parse(JSON.stringify(v.ops)); puntero = ops.length;
          cerrarModal(); sincronizarYRedibujar(null);
          estado('Versión restaurada: pulsa 💾 Guardar para fijarla');
        };
        row.appendChild(b); lista.appendChild(row);
      });
    } catch (e) {
      modal.querySelector('#ei-ver-est').textContent = 'Error: ' + (e.message || e);
    }
  }
  function cerrarModal() { if (modal) { modal.remove(); modal = null; } }

  function inyectarCSS() {
    if (document.getElementById('ei-css')) return;
    const st = document.createElement('style'); st.id = 'ei-css';
    st.textContent = `
      body.ei-on { padding-top: 52px; }
      body.ei-on:not(.ei-preview) main *:hover, body.ei-on:not(.ei-preview) #grid *:hover { outline: 1px dashed rgba(66,133,244,.8); outline-offset: 1px; }
      .ei-sel { outline: 3px solid #e5b457 !important; outline-offset: 2px; }
      [contenteditable="true"].ei-sel { outline: 3px dashed #4285F4 !important; }
      .ei-editando { outline: 4px solid #4285F4 !important; outline-offset: 3px;
        box-shadow: 0 0 0 6px rgba(66,133,244,.35), 0 10px 30px rgba(0,0,0,.45) !important;
        background-color: rgba(66,133,244,.14) !important; caret-color: #4285F4;
        position: relative; z-index: 99980; }
      .ei-editando::selection { background: rgba(66,133,244,.45); }
      #ei-toolbar { position:fixed; top:0; left:0; right:0; z-index:99990; background:#1b2237; color:#fff;
        border-bottom:2px solid #e5b457; padding:6px 10px; display:flex; flex-wrap:wrap; gap:5px; align-items:center;
        font:13px/1.3 -apple-system,"Segoe UI",Roboto,sans-serif; box-shadow:0 4px 18px rgba(0,0,0,.35); }
      #ei-toolbar .ei-tit { font-weight:800; color:#f6d58e; margin-right:4px; }
      .ei-btn { background:rgba(255,255,255,.12); color:#fff; border:1px solid rgba(255,255,255,.25); border-radius:6px;
        padding:5px 9px; cursor:pointer; font-size:12px; font-weight:600; min-height:30px; }
      .ei-btn:hover { background:rgba(255,255,255,.25); }
      .ei-btn:disabled { opacity:.45; cursor:not-allowed; }
      .ei-btn.pri { background:#2d7a4f; border-color:#46a36e; }
      .ei-btn.dan { background:#8f2323; border-color:#c94a4a; }
      #ei-estado { margin-left:auto; color:#f6d58e; font-size:12px; }
      #ei-panel { position:fixed; top:52px; right:0; bottom:0; width:300px; max-width:92vw; z-index:99989;
        background:#232c47; color:#f4f6fb; overflow-y:auto; padding:10px; font:13px/1.4 -apple-system,"Segoe UI",Roboto,sans-serif;
        box-shadow:-4px 0 18px rgba(0,0,0,.35); }
      #ei-panel h4 { margin:12px 0 5px; color:#f6d58e; font-size:12px; text-transform:uppercase; letter-spacing:.05em; }
      #ei-panel .ei-desc { background:rgba(255,255,255,.08); border-radius:8px; padding:7px 9px; overflow-wrap:anywhere; }
      #ei-panel .ei-fila { display:flex; flex-wrap:wrap; gap:4px; align-items:center; margin:4px 0; }
      #ei-panel label { font-size:11px; color:#c9d2ea; display:flex; flex-direction:column; gap:2px; flex:1 1 86px; }
      #ei-panel input[type="text"], #ei-panel input[type="number"], #ei-panel select, #ei-panel textarea {
        background:#141b30; color:#fff; border:1px solid rgba(255,255,255,.3); border-radius:5px; padding:5px; font-size:12px; width:100%; }
      #ei-panel input[type="color"] { width:44px; height:30px; padding:1px; background:transparent; border:1px solid rgba(255,255,255,.3); border-radius:5px; }
      #ei-panel textarea { min-height:70px; }
      .ei-miga { background:rgba(255,255,255,.1); border:1px solid rgba(255,255,255,.2); color:#fff; border-radius:99px;
        padding:2px 8px; font-size:11px; cursor:pointer; }
      #ei-minibar { position:absolute; z-index:99988; display:none; gap:3px; }
      #ei-minibar button { width:30px; height:30px; border-radius:50%; border:2px solid #fff; color:#fff; font-weight:900;
        cursor:pointer; box-shadow:0 2px 8px rgba(0,0,0,.4); font-size:14px; line-height:1; }
      #ei-mb-x { background:#c0392b; } #ei-mb-drag { background:#1b2237; cursor:grab !important; }
      #ei-mb-dup { background:#2d7a4f; } #ei-mb-resize { background:#7a2a36; cursor:nwse-resize !important; }
      body.ei-preview #ei-toolbar, body.ei-preview #ei-panel, body.ei-preview #ei-minibar { display:none !important; }
      body.ei-preview { padding-top:0; }
      body.ei-preview .ei-sel { outline:none !important; }
      #ei-volver { position:fixed; bottom:14px; right:14px; z-index:99991; display:none; padding:11px 16px; border-radius:999px;
        background:#1b2237; color:#fff; border:2px solid #e5b457; font-weight:800; cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,.4); }
      body.ei-preview #ei-volver { display:block; }
      .ei-modal-bg { position:fixed; inset:0; z-index:99999; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center; padding:14px; }
      .ei-modal { background:#232c47; color:#fff; border-radius:14px; max-width:560px; width:100%; max-height:86vh; overflow:auto; padding:18px;
        font:14px/1.45 -apple-system,"Segoe UI",Roboto,sans-serif; }
      .ei-ver-row { display:flex; justify-content:space-between; align-items:center; gap:8px; border:1px solid rgba(255,255,255,.2);
        border-radius:8px; padding:8px 10px; margin-bottom:6px; }
      @media (max-width:760px) { #ei-panel { top:auto; left:0; right:0; bottom:0; width:auto; max-height:46vh; } body.ei-on { padding-bottom:46vh; } }
    `;
    document.head.appendChild(st);
  }

  function crearToolbar() {
    toolbar = document.createElement('div'); toolbar.id = 'ei-toolbar';
    toolbar.innerHTML =
      '<span class="ei-tit">✏️ Editor integral</span>' +
      '<button type="button" class="ei-btn" id="ei-deshacer">↩️ Deshacer</button>' +
      '<button type="button" class="ei-btn" id="ei-rehacer">↪️ Rehacer</button>' +
      '<button type="button" class="ei-btn pri" id="ei-guardar">💾 Guardar cambios</button>' +
      '<button type="button" class="ei-btn" id="ei-preview">👁️ Vista administrador</button>' +
      '<button type="button" class="ei-btn" id="ei-versiones">🕒 Versiones</button>' +
      '<button type="button" class="ei-btn" id="ei-pagina">▦ Página completa</button>' +
      '<button type="button" class="ei-btn dan" id="ei-salir">✖ Salir</button>' +
      '<span id="ei-estado"></span>';
    document.body.appendChild(toolbar);
    toolbar.querySelector('#ei-deshacer').onclick = deshacer;
    toolbar.querySelector('#ei-rehacer').onclick = rehacer;
    toolbar.querySelector('#ei-guardar').onclick = guardar;
    toolbar.querySelector('#ei-versiones').onclick = abrirVersiones;
    toolbar.querySelector('#ei-pagina').onclick = () => seleccionar(document.querySelector('main'));
    toolbar.querySelector('#ei-preview').onclick = () => { vistaAlumno = true; document.body.classList.add('ei-preview'); };
    toolbar.querySelector('#ei-salir').onclick = () => desactivar(false);
    btnVolver = document.createElement('button');
    btnVolver.id = 'ei-volver'; btnVolver.type = 'button'; btnVolver.textContent = '✏️ Volver a editar';
    btnVolver.onclick = () => { vistaAlumno = false; document.body.classList.remove('ei-preview'); posicionarMiniBar(); };
    document.body.appendChild(btnVolver);
  }

  function crearMiniBar() {
    miniBar = document.createElement('div'); miniBar.id = 'ei-minibar';
    miniBar.innerHTML =
      '<button type="button" id="ei-mb-drag" title="Arrastrar libremente">⠿</button>' +
      '<button type="button" id="ei-mb-dup" title="Duplicar">⧉</button>' +
      '<button type="button" id="ei-mb-resize" title="Cambiar tamaño">⤡</button>' +
      '<button type="button" id="ei-mb-x" title="Eliminar">✕</button>';
    document.body.appendChild(miniBar);
    miniBar.querySelector('#ei-mb-x').onclick = eliminar;
    miniBar.querySelector('#ei-mb-dup').onclick = duplicar;
    arrastrarLibre(miniBar.querySelector('#ei-mb-drag'));
    redimensionar(miniBar.querySelector('#ei-mb-resize'));
  }

  function posicionarMiniBar() {
    if (!miniBar) return;
    if (!sel || vistaAlumno || !activo) { miniBar.style.display = 'none'; return; }
    const r = sel.getBoundingClientRect();
    miniBar.style.display = 'flex';
    miniBar.style.left = Math.max(4, window.scrollX + r.left) + 'px';
    miniBar.style.top = (r.top < 110
      ? window.scrollY + r.bottom + 6
      : window.scrollY + r.top - 34) + 'px';
  }

  function arrastrarLibre(handle) {
    handle.addEventListener('pointerdown', (e) => {
      if (!sel) return;
      e.preventDefault(); handle.setPointerCapture(e.pointerId);
      const el = sel, x0 = e.clientX, y0 = e.clientY;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform || '');
      const tx0 = m ? parseFloat(m[1]) : 0, ty0 = m ? parseFloat(m[2]) : 0;
      const resto = (el.style.transform || '').replace(/translate\([^)]*\)/, '').trim();
      function mover(ev) {
        el.style.transform = ('translate(' + (tx0 + ev.clientX - x0) + 'px,' + (ty0 + ev.clientY - y0) + 'px) ' + resto).trim();
        posicionarMiniBar();
      }
      function soltar() {
        handle.removeEventListener('pointermove', mover);
        handle.removeEventListener('pointerup', soltar);
        registrar({ t: 'style', id: eid(el), css: el.getAttribute('style') || '' }, true);
        pintarPanel();
      }
      handle.addEventListener('pointermove', mover);
      handle.addEventListener('pointerup', soltar);
    });
  }
  function redimensionar(handle) {
    handle.addEventListener('pointerdown', (e) => {
      if (!sel) return;
      e.preventDefault(); handle.setPointerCapture(e.pointerId);
      const el = sel, x0 = e.clientX, y0 = e.clientY, r = el.getBoundingClientRect();
      function mover(ev) {
        el.style.width = Math.max(20, r.width + ev.clientX - x0) + 'px';
        el.style.height = Math.max(16, r.height + ev.clientY - y0) + 'px';
        el.style.maxWidth = 'none';
        posicionarMiniBar();
      }
      function soltar() {
        handle.removeEventListener('pointermove', mover);
        handle.removeEventListener('pointerup', soltar);
        registrar({ t: 'style', id: eid(el), css: el.getAttribute('style') || '' }, true);
        pintarPanel();
      }
      handle.addEventListener('pointermove', mover);
      handle.addEventListener('pointerup', soltar);
    });
  }

  function campo(etiqueta, inner) { return '<label>' + etiqueta + inner + '</label>'; }
  function rgbAHex(rgb) {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb || '');
    if (!m) return '#000000';
    return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  }

  function pintarPanel() {
    if (!panel) return;
    if (!sel) {
      panel.innerHTML = '<div class="ei-desc"><strong>Toca cualquier elemento de la página</strong> para editarlo: una caja, un título, una letra, una foto, un video, un botón…<br><br>Doble clic sobre un texto para escribir directamente en él.</div>';
      return;
    }
    const cs = getComputedStyle(sel);
    const migas = [];
    let a = sel;
    while (a && a !== document.body) { migas.unshift(a); if (a.tagName === 'MAIN' || a.id === 'grid') break; a = a.parentElement; }
    const esEnlace = sel.tagName === 'A';
    const esImg = sel.tagName === 'IMG';
    panel.innerHTML =
      '<div class="ei-desc"><strong>' + descripcion(sel).replace(/</g, '&lt;') + '</strong></div>' +
      '<h4>Ubicación</h4><div class="ei-fila" id="ei-migas">' +
        migas.map((m, i) => '<button type="button" class="ei-miga" data-i="' + i + '">' + m.tagName.toLowerCase() + (m.id ? '#' + m.id : '') + '</button>').join(' › ') +
      '</div><div class="ei-fila">' +
        '<button type="button" class="ei-btn" id="ei-padre">⬆ Padre</button>' +
        '<button type="button" class="ei-btn" id="ei-hijo">⬇ Primer hijo</button>' +
        '<button type="button" class="ei-btn" id="ei-ant">← Anterior</button>' +
        '<button type="button" class="ei-btn" id="ei-sig">Siguiente →</button>' +
      '</div>' +
      '<h4>Elemento</h4><div class="ei-fila">' +
        '<button type="button" class="ei-btn pri" id="ei-texto">✏️ Editar texto</button>' +
        '<button type="button" class="ei-btn" id="ei-dup">⧉ Duplicar</button>' +
        '<button type="button" class="ei-btn dan" id="ei-del">✕ Eliminar</button>' +
      '</div><div class="ei-fila">' +
        '<button type="button" class="ei-btn" id="ei-subir">⬆️ Mover antes</button>' +
        '<button type="button" class="ei-btn" id="ei-bajar">⬇️ Mover después</button>' +
        '<button type="button" class="ei-btn" id="ei-sustituir">🔄 Sustituir archivo</button>' +
      '</div>' +
      (esEnlace ? '<div class="ei-fila">' + campo('Enlace (href)', '<input type="text" id="ei-href" value="' + (sel.getAttribute('href') || '').replace(/"/g, '&quot;') + '">') + '</div>' : '') +
      (esImg ? '<div class="ei-fila">' + campo('Texto alternativo', '<input type="text" id="ei-alt" value="' + (sel.getAttribute('alt') || '').replace(/"/g, '&quot;') + '">') + '</div>' : '') +
      '<div class="ei-fila">' +
        campo('Clase CSS', '<input type="text" id="ei-clase" value="' + String(sel.className || '').replace('ei-sel', '').trim().replace(/"/g, '&quot;') + '">') +
        campo('Id', '<input type="text" id="ei-id" value="' + (sel.id || '').replace(/"/g, '&quot;') + '">') +
      '</div>' +
      '<h4>Agregar junto a este elemento</h4>' +
      '<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="ei-dentro" style="width:auto"> Agregar DENTRO de este elemento</label>' +
      '<div class="ei-fila">' +
        '<button type="button" class="ei-btn" data-add="texto">+ Texto</button>' +
        '<button type="button" class="ei-btn" data-add="titulo">+ Título</button>' +
        '<button type="button" class="ei-btn" data-add="caja">+ Caja</button>' +
        '<button type="button" class="ei-btn" data-add="columnas">+ Columnas</button>' +
        '<button type="button" class="ei-btn" data-add="boton">+ Botón/enlace</button>' +
        '<button type="button" class="ei-btn" data-add="lista">+ Lista</button>' +
        '<button type="button" class="ei-btn" data-add="separador">+ Separador</button>' +
      '</div><div class="ei-fila">' +
        '<button type="button" class="ei-btn" data-file="imagen">+ Imagen/foto</button>' +
        '<button type="button" class="ei-btn" data-file="video">+ Video</button>' +
        '<button type="button" class="ei-btn" data-file="audio">+ Audio</button>' +
        '<button type="button" class="ei-btn" data-file="doc">+ Documento</button>' +
      '</div>' +
      '<h4>Texto y tipografía</h4><div class="ei-fila">' +
        '<label>Color texto<input type="color" id="ei-color" value="' + rgbAHex(cs.color) + '"></label>' +
        '<label>Fondo<input type="color" id="ei-fondo" value="' + rgbAHex(cs.backgroundColor) + '"></label>' +
        campo('Tamaño (px)', '<input type="number" id="ei-fsize" value="' + Math.round(parseFloat(cs.fontSize)) + '">') +
      '</div><div class="ei-fila">' +
        campo('Tipografía', '<select id="ei-ffam"><option value="">(la de la página)</option><option>Georgia, serif</option><option>Palatino, Georgia, serif</option><option>Arial, sans-serif</option><option>Verdana, sans-serif</option><option>\'Courier New\', monospace</option></select>') +
        campo('Alineación', '<select id="ei-align"><option value="">(normal)</option><option>left</option><option>center</option><option>right</option><option>justify</option></select>') +
      '</div><div class="ei-fila">' +
        '<button type="button" class="ei-btn" id="ei-bold"><b>N</b></button>' +
        '<button type="button" class="ei-btn" id="ei-italic"><i>K</i></button>' +
        '<button type="button" class="ei-btn" id="ei-underline"><u>S</u></button>' +
        campo('Interlineado', '<input type="text" id="ei-lh" placeholder="1.5" value="' + (sel.style.lineHeight || '') + '">') +
        campo('Espacio letras', '<input type="text" id="ei-ls" placeholder="0.02em" value="' + (sel.style.letterSpacing || '') + '">') +
      '</div>' +
      '<h4>Caja, tamaño y posición</h4><div class="ei-fila">' +
        campo('Ancho', '<input type="text" id="ei-w" placeholder="100%, 300px…" value="' + (sel.style.width || '') + '">') +
        campo('Alto', '<input type="text" id="ei-h" placeholder="auto, 200px…" value="' + (sel.style.height || '') + '">') +
        campo('Ancho máx.', '<input type="text" id="ei-maxw" value="' + (sel.style.maxWidth || '') + '">') +
      '</div><div class="ei-fila">' +
        campo('Relleno (padding)', '<input type="text" id="ei-pad" placeholder="12px 16px" value="' + (sel.style.padding || '') + '">') +
        campo('Margen', '<input type="text" id="ei-mar" placeholder="12px auto" value="' + (sel.style.margin || '') + '">') +
      '</div><div class="ei-fila">' +
        campo('Borde', '<input type="text" id="ei-borde" placeholder="2px solid #8a3324" value="' + (sel.style.border || '') + '">') +
        campo('Esquinas (radio)', '<input type="text" id="ei-radio" placeholder="12px" value="' + (sel.style.borderRadius || '') + '">') +
      '</div><div class="ei-fila">' +
        campo('Sombra', '<select id="ei-sombra"><option value="">(normal)</option><option value="none">Sin sombra</option><option value="0 2px 8px rgba(0,0,0,.25)">Suave</option><option value="0 8px 24px rgba(0,0,0,.4)">Fuerte</option></select>') +
        campo('Opacidad 0–1', '<input type="number" id="ei-op" step="0.1" min="0" max="1" value="' + (sel.style.opacity || '') + '">') +
      '</div><div class="ei-fila">' +
        campo('Mostrar como', '<select id="ei-display"><option value="">(normal)</option><option>block</option><option>flex</option><option>grid</option><option>inline-block</option><option>inline</option><option>none</option></select>') +
        campo('Dirección flex', '<select id="ei-flexdir"><option value="">(normal)</option><option>row</option><option>column</option><option>row-reverse</option><option>column-reverse</option></select>') +
        campo('Espacio (gap)', '<input type="text" id="ei-gap" placeholder="10px" value="' + (sel.style.gap || '') + '">') +
      '</div><div class="ei-fila">' +
        campo('Posición', '<select id="ei-pos"><option value="">(normal)</option><option>relative</option><option>absolute</option><option>fixed</option><option>sticky</option></select>') +
        campo('Arriba (top)', '<input type="text" id="ei-top" value="' + (sel.style.top || '') + '">') +
        campo('Izquierda', '<input type="text" id="ei-left" value="' + (sel.style.left || '') + '">') +
        campo('Capa (z)', '<input type="number" id="ei-z" value="' + (sel.style.zIndex || '') + '">') +
      '</div><div class="ei-fila">' +
        campo('Girar (grados)', '<input type="number" id="ei-rot" value="">') +
        campo('Escala', '<input type="number" id="ei-esc" step="0.1" value="">') +
        '<button type="button" class="ei-btn" id="ei-quitar-estilo">Quitar estilos propios</button>' +
      '</div>' +
      '<h4>Contenido interno (HTML)</h4>' +
      '<textarea id="ei-html"></textarea>' +
      '<div class="ei-fila"><button type="button" class="ei-btn pri" id="ei-aplicar-html">Aplicar contenido</button></div>' +
      '<p style="color:#c9d2ea;font-size:11px">Arrastra con ⠿ para mover libremente, ⤡ para cambiar tamaño, ✕ para eliminar. Todo se guarda en Supabase con 💾.</p>';

    const $ = (id) => panel.querySelector(id);
    panel.querySelectorAll('.ei-miga').forEach((b) => { b.onclick = () => seleccionar(migas[Number(b.dataset.i)]); });
    $('#ei-padre').onclick = () => { if (sel.parentElement && enPagina(sel.parentElement)) seleccionar(sel.parentElement); };
    $('#ei-hijo').onclick = () => { if (sel.firstElementChild) seleccionar(sel.firstElementChild); };
    $('#ei-ant').onclick = () => { if (sel.previousElementSibling) seleccionar(sel.previousElementSibling); };
    $('#ei-sig').onclick = () => { if (sel.nextElementSibling) seleccionar(sel.nextElementSibling); };
    $('#ei-texto').onclick = editarTexto;
    $('#ei-dup').onclick = duplicar;
    $('#ei-del').onclick = eliminar;
    $('#ei-subir').onclick = () => moverEnOrden(-1);
    $('#ei-bajar').onclick = () => moverEnOrden(1);
    $('#ei-sustituir').onclick = sustituirArchivo;

    const plantillas = {
      texto: '<p style="margin:10px 0">Texto nuevo. Haz doble clic para escribir.</p>',
      titulo: '<h2 style="text-align:center;margin:14px 0 6px">Título nuevo</h2>',
      caja: '<div style="background:var(--ch);border:1px solid var(--ln);border-radius:12px;padding:16px;margin:12px 0"><p style="margin:0">Caja nueva. Doble clic para editar su contenido.</p></div>',
      columnas: '<div style="display:flex;gap:12px;margin:12px 0"><div style="flex:1;background:var(--ch);border-radius:10px;padding:12px"><p style="margin:0">Columna 1</p></div><div style="flex:1;background:var(--ch);border-radius:10px;padding:12px"><p style="margin:0">Columna 2</p></div></div>',
      boton: '<p style="text-align:center;margin:12px 0"><a class="b" href="#indice">Botón nuevo</a></p>',
      lista: '<ul style="margin:10px 0;padding-left:22px"><li>Primer punto</li><li>Segundo punto</li></ul>',
      separador: '<hr style="border:0;border-top:2px solid var(--ln);margin:18px 0">'
    };
    panel.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => insertarHTML(plantillas[b.dataset.add]); });
    panel.querySelectorAll('[data-file]').forEach((b) => { b.onclick = () => agregarArchivo(b.dataset.file); });

    const ligar = (id, fn) => { const n = $(id); if (n) n.addEventListener('change', () => fn(n.value)); };
    ligar('#ei-color', (v) => aplicarEstilo('color', v));
    ligar('#ei-fondo', (v) => aplicarEstilo('background-color', v));
    ligar('#ei-fsize', (v) => aplicarEstilo('font-size', v ? v + 'px' : ''));
    ligar('#ei-ffam', (v) => aplicarEstilo('font-family', v));
    ligar('#ei-align', (v) => aplicarEstilo('text-align', v));
    ligar('#ei-lh', (v) => aplicarEstilo('line-height', v));
    ligar('#ei-ls', (v) => aplicarEstilo('letter-spacing', v));
    ligar('#ei-w', (v) => aplicarEstilo('width', v));
    ligar('#ei-h', (v) => aplicarEstilo('height', v));
    ligar('#ei-maxw', (v) => aplicarEstilo('max-width', v));
    ligar('#ei-pad', (v) => aplicarEstilo('padding', v));
    ligar('#ei-mar', (v) => aplicarEstilo('margin', v));
    ligar('#ei-borde', (v) => aplicarEstilo('border', v));
    ligar('#ei-radio', (v) => aplicarEstilo('border-radius', v));
    ligar('#ei-sombra', (v) => aplicarEstilo('box-shadow', v));
    ligar('#ei-op', (v) => aplicarEstilo('opacity', v));
    ligar('#ei-display', (v) => aplicarEstilo('display', v));
    ligar('#ei-flexdir', (v) => { aplicarEstilo('display', 'flex'); aplicarEstilo('flex-direction', v); });
    ligar('#ei-gap', (v) => aplicarEstilo('gap', v));
    ligar('#ei-pos', (v) => aplicarEstilo('position', v));
    ligar('#ei-top', (v) => aplicarEstilo('top', v));
    ligar('#ei-left', (v) => aplicarEstilo('left', v));
    ligar('#ei-z', (v) => aplicarEstilo('z-index', v));
    const transformar = () => {
      const rot = $('#ei-rot').value, esc = $('#ei-esc').value;
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(sel.style.transform || '');
      const tr = m ? 'translate(' + m[1] + 'px,' + m[2] + 'px) ' : '';
      aplicarEstilo('transform', (tr + (rot ? 'rotate(' + rot + 'deg) ' : '') + (esc ? 'scale(' + esc + ')' : '')).trim());
    };
    ligar('#ei-rot', transformar); ligar('#ei-esc', transformar);
    $('#ei-bold').onclick = () => aplicarEstilo('font-weight', sel.style.fontWeight === '700' ? '' : '700');
    $('#ei-italic').onclick = () => aplicarEstilo('font-style', sel.style.fontStyle === 'italic' ? '' : 'italic');
    $('#ei-underline').onclick = () => aplicarEstilo('text-decoration', sel.style.textDecoration === 'underline' ? '' : 'underline');
    $('#ei-quitar-estilo').onclick = () => { sel.removeAttribute('style'); registrar({ t: 'style', id: eid(sel), css: '' }, true); pintarPanel(); posicionarMiniBar(); };

    ligar('#ei-clase', (v) => { sel.className = v; sel.classList.add('ei-sel'); registrar({ t: 'attr', id: eid(sel), name: 'class', value: v }); });
    ligar('#ei-id', (v) => { sel.id = v; registrar({ t: 'attr', id: eid(sel), name: 'id', value: v }); });
    if (esEnlace) ligar('#ei-href', (v) => { sel.setAttribute('href', v); registrar({ t: 'attr', id: eid(sel), name: 'href', value: v }); });
    if (esImg) ligar('#ei-alt', (v) => { sel.setAttribute('alt', v); registrar({ t: 'attr', id: eid(sel), name: 'alt', value: v }); });

    const ta = $('#ei-html');
    ta.value = sel.innerHTML;
    $('#ei-aplicar-html').onclick = () => {
      sel.innerHTML = app().sanitizarEditorHTML(ta.value);
      const base = eid(sel);
      sel.querySelectorAll('*').forEach((h, i) => h.setAttribute('data-eid', base + '-c' + i));
      registrar({ t: 'html', id: base, html: sel.innerHTML });
      seleccionar(sel);
    };
  }

  function insertarEnCursor(texto) {
    // Inserción nativa del navegador, verificando que el texto sí cambió:
    // en botones/enlaces editables puede decir que sí sin insertar nada.
    try {
      const antes = editandoTexto ? editandoTexto.textContent.length : -1;
      if (document.execCommand && document.execCommand('insertText', false, texto) &&
          editandoTexto && editandoTexto.textContent.length !== antes) return;
    } catch (e) { /* sigue con el método manual */ }
    const seleccion = window.getSelection();
    if (!seleccion || !seleccion.rangeCount) return;
    const rango = seleccion.getRangeAt(0);
    if (editandoTexto && !editandoTexto.contains(rango.startContainer)) return;
    rango.deleteContents();
    const nodo = document.createTextNode(texto);
    rango.insertNode(nodo);
    rango.setStartAfter(nodo);
    rango.collapse(true);
    seleccion.removeAllRanges();
    seleccion.addRange(rango);
  }
  function insertarSaltoEnCursor() {
    const seleccion = window.getSelection();
    if (!seleccion || !seleccion.rangeCount) return;
    const rango = seleccion.getRangeAt(0);
    if (editandoTexto && !editandoTexto.contains(rango.startContainer)) return;
    rango.deleteContents();
    const br = document.createElement('br');
    rango.insertNode(br);
    rango.setStartAfter(br);
    rango.collapse(true);
    seleccion.removeAllRanges();
    seleccion.addRange(rango);
  }
  function escribiendo(e) {
    const t = e.target;
    return !!(editandoTexto ||
      (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) ||
      (document.activeElement && document.activeElement.isContentEditable));
  }
  function alTecla(e) {
    if (!activo || vistaAlumno) return;
    if (escribiendo(e)) {
      // Escribiendo: ninguna tecla llega a la página ni a los atajos del
      // editor. La barra espaciadora SIEMPRE escribe un espacio (en un
      // botón o enlace el navegador la interpretaría como clic/navegación).
      e.stopPropagation();
      if ((e.key === ' ' || e.key === 'Spacebar' || e.code === 'Space') && editandoTexto) {
        e.preventDefault();
        insertarEnCursor('\u00A0'); // espacio duro: el navegador no lo borra al final del texto
      } else if (e.key === 'Enter' && editandoTexto &&
                 /^(BUTTON|A)$/.test(editandoTexto.tagName)) {
        e.preventDefault();
        insertarSaltoEnCursor();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); // sin atajos mientras se escribe
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); guardar(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); deshacer(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); rehacer(); }
    else if (e.key === 'Delete' && sel) { e.preventDefault(); eliminar(); }
  }
  function alSoltarTecla(e) {
    if (!activo || vistaAlumno || !escribiendo(e)) return;
    // Al soltar la barra espaciadora sobre un botón, el navegador dispara
    // el clic: se detiene aquí para que nunca navegue mientras se escribe.
    e.stopPropagation();
    if ((e.key === ' ' || e.code === 'Space' || e.key === 'Enter') && editandoTexto) {
      e.preventDefault();
    }
  }

  function activar() {
    if (activo) return;
    const u = app() && app().getUsuario();
    if (!u || !u.esSuperadmin) return;
    activo = true; vistaAlumno = false;
    const datos = app().getEditorIntegral();
    ops = datos && Array.isArray(datos.ops) ? JSON.parse(JSON.stringify(datos.ops)) : [];
    puntero = ops.length; guardadoHasta = puntero;
    inyectarCSS();
    document.body.classList.add('ei-on');
    document.body.classList.remove('ei-preview');
    crearToolbar();
    panel = document.createElement('div'); panel.id = 'ei-panel';
    document.body.appendChild(panel);
    crearMiniBar();
    document.addEventListener('click', alHacerClic, true);
    document.addEventListener('dblclick', alDobleClic, true);
    document.addEventListener('keydown', alTecla, true);
    document.addEventListener('keyup', alSoltarTecla, true);
    document.addEventListener('keypress', alSoltarTecla, true);
    window.addEventListener('scroll', posicionarMiniBar, { passive: true });
    window.addEventListener('resize', posicionarMiniBar);
    window.addEventListener('beforeunload', avisoSinGuardar);
    pintarPanel(); estado();
  }
  function avisoSinGuardar(e) { if (activo && sucio()) { e.preventDefault(); e.returnValue = ''; } }

  function desactivar(forzar) {
    if (!activo) return;
    if (!forzar && sucio() && !confirm('Tienes cambios sin guardar. ¿Salir del editor sin guardar?')) return;
    activo = false; vistaAlumno = false;
    document.body.classList.remove('ei-on', 'ei-preview');
    if (sel) sel.classList.remove('ei-sel');
    sel = null;
    [toolbar, panel, miniBar, btnVolver].forEach((n) => { if (n) n.remove(); });
    toolbar = panel = miniBar = btnVolver = null;
    cerrarModal();
    document.removeEventListener('click', alHacerClic, true);
    document.removeEventListener('dblclick', alDobleClic, true);
    document.removeEventListener('keydown', alTecla, true);
    document.removeEventListener('keyup', alSoltarTecla, true);
    document.removeEventListener('keypress', alSoltarTecla, true);
    window.removeEventListener('scroll', posicionarMiniBar);
    window.removeEventListener('resize', posicionarMiniBar);
    window.removeEventListener('beforeunload', avisoSinGuardar);
  }

  window.CursoWYSIWYG = {
    activar: activar,
    desactivar: desactivar,
    estaActivo: () => activo
  };
})();
