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

  function campoMedia(el, items, onChange) {
    const mediaList = el('div', { class: 'media-list' });
    const selTipo = el('select', { class: 'inp' },
      el('option', { value: 'i' }, 'Imagen'),
      el('option', { value: 'a' }, 'Audio'),
      el('option', { value: 'v' }, 'Video'),
      el('option', { value: 's' }, 'Sticker'),
      el('option', { value: 'd' }, 'Documento'),
      el('option', { value: 'n' }, 'Nota')
    );
    const inVal = el('input', { type: 'text', class: 'inp', placeholder: 'archivo.jpg  o  archivo.pdf|Etiqueta' });
    function pintar() {
      mediaList.replaceChildren(...items.map((m, i) => {
        const tipo = m[0];
        const val = String(m).slice(2);
        return el('div', { class: 'media-row' },
          el('span', { class: 'badge' }, TIPO_LABEL[tipo] || tipo),
          el('span', { class: 'media-name', title: m }, val),
          el('div', { class: 'media-actions' },
            i > 0 ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const t = items[i - 1]; items[i - 1] = items[i]; items[i] = t; pintar(); onChange(); } }, '↑') : null,
            i < items.length - 1 ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { const t = items[i + 1]; items[i + 1] = items[i]; items[i] = t; pintar(); onChange(); } }, '↓') : null,
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { items.splice(i, 1); pintar(); onChange(); } }, 'Quitar')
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
          selTipo, inVal,
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
            const v = inVal.value.trim();
            if (!v) return;
            items.push(selTipo.value + ':' + v);
            inVal.value = '';
            pintar();
            onChange();
          } }, 'Agregar')
        )
      )
    };
  }

  function zonaSubida(el, client, items, pintar, status, describirError) {
    const inp = el('input', { type: 'file', multiple: '', accept: 'image/*,audio/*,video/*,.pdf,.doc,.docx,.webp' });
    inp.addEventListener('change', async () => {
      const files = Array.from(inp.files || []);
      inp.value = '';
      for (const file of files) {
        const nombre = file.name.replace(/[^\w.\-]+/g, '_');
        status.className = 'muted';
        status.textContent = 'Subiendo ' + nombre + '…';
        const { error } = await client.storage.from('assets').upload(nombre, file, { upsert: false, contentType: file.type || undefined });
        if (error && !/already exists|duplicate|resource already/i.test(error.message || '')) {
          status.className = 'notice is-bad';
          status.textContent = describirError(error);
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

  async function guardarTema(client, tema, payload) {
    if (tema.id) {
      const { error } = await client.from('curso_temas').update(payload).eq('id', tema.id);
      if (error) throw error;
      return;
    }
    const { data: ex, error: e1 } = await client.from('curso_temas').select('id').eq('numero', tema.numero).maybeSingle();
    if (e1) throw e1;
    if (ex && ex.id) {
      const { error } = await client.from('curso_temas').update(payload).eq('id', ex.id);
      if (error) throw error;
    } else {
      const { error } = await client.from('curso_temas').insert([payload]);
      if (error) throw error;
    }
  }

  async function render(box, ctx) {
    const { client, el, own, describirError } = ctx;
    if (own.rol !== 'superadmin' && !(own.fila && own.fila.puede_editar_contenido)) {
      box.replaceChildren(el('h2', null, 'Editor de temas'), el('div', { class: 'notice' }, 'Solo el superadministrador o editores autorizados pueden acceder a este módulo.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' }, 'Cargando…');
    const contenido = el('div', { class: 'editor-wrap' });
    box.replaceChildren(
      el('h2', null, 'Editor del curso'),
      el('p', { class: 'lead' }, 'Administra INICIO, FIN, NOGIF, los 49 temas, CONTACTOS (tema 26) y el historial. Los cambios se guardan en Supabase y la vista de alumnos los toma al recargar.'),
      status,
      contenido
    );

    let temasDB = [];
    let cfg = {};
    try {
      const { data, error } = await client.from('curso_temas')
        .select('id,numero,titulo,texto,mostrar_gif,bloques_media,visible,updated_at,updated_by,eliminado_at')
        .order('numero');
      if (error) throw error;
      temasDB = (data || []).filter((t) => !t.eliminado_at);
      try { cfg = await leerConfigMapa(client); } catch (_) { cfg = {}; }
    } catch (err) {
      const msg = String(err.message || '');
      if (/does not exist|PGRST205|not found/i.test(msg)) {
        status.className = 'notice';
        status.textContent = 'Falta ejecutar en Supabase sql/01_tablas_y_rls.sql y sql/02_grants_y_unicos.sql. Mientras tanto se muestra el original en solo lectura.';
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
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
          const n = maxN + 1;
          abrirEditor(temaOriginal(n), false, client, el, contenido, status, ctx, volverLista);
        } }, 'Añadir tema ' + (maxN + 1))
      ),
      listaTemas(el, mapaDB, maxN, client, contenido, status, ctx, volverLista)
    );
  }

  function pintarListaOriginal(contenido, el) {
    const filas = [];
    for (let n = 1; n <= 49; n++) {
      filas.push(el('div', { class: 'card media-row' }, el('strong', null, n + '. ' + TITULOS_ORIGINALES[n - 1])));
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
    const inicio = Array.isArray(cfg.inicio) && cfg.inicio.length ? cfg.inicio.slice() : INICIO_ORIGINAL.slice();
    const finTexto = typeof cfg.fin_texto === 'string' && cfg.fin_texto ? cfg.fin_texto : FIN_TEXTO_ORIGINAL;
    const finMedia = Array.isArray(cfg.fin_media) && cfg.fin_media.length ? cfg.fin_media.slice() : FIN_MEDIA_ORIGINAL.slice();
    const inFin = el('textarea', { class: 'inp', rows: '8' });
    inFin.value = finTexto;
    const stIni = el('p', { class: 'muted', role: 'status' });
    const stFin = el('p', { class: 'muted', role: 'status' });
    const mediaIni = campoMedia(el, inicio, () => {});
    const mediaFin = campoMedia(el, finMedia, () => {});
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
    let grupos = Array.isArray(cfg.contactos) && cfg.contactos.length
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
      el('p', { class: 'muted' }, 'Responsables de cuestionarios. Se muestran en el tema 26 de la vista de alumnos.'),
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
    let mediaItems = mediaSinHtml(tema.bloques_media);
    const statusEd = el('p', { class: 'muted', role: 'status' });
    const inTitulo = el('input', { type: 'text', class: 'inp', value: tema.titulo || '' });
    const inTexto = el('textarea', { class: 'inp', rows: '6', placeholder: 'Texto adicional del tema (opcional)…' });
    inTexto.value = tema.texto || '';
    const chkGif = el('input', { type: 'checkbox' });
    chkGif.checked = tema.mostrar_gif !== false;
    const chkVisible = el('input', { type: 'checkbox' });
    chkVisible.checked = tema.visible !== false;
    const media = campoMedia(el, mediaItems, () => {});
    mediaItems = media.items;

    const prevBox = el('div', { class: 'preview', hidden: '' });
    const btnPrev = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => {
      const vis = prevBox.hasAttribute('hidden');
      if (vis) prevBox.removeAttribute('hidden'); else prevBox.setAttribute('hidden', '');
      btnPrev.textContent = vis ? 'Ocultar vista previa' : 'Vista previa';
      if (vis) {
        prevBox.innerHTML = '<h3>Tema ' + tema.numero + ': ' + esc(inTitulo.value) + '</h3>' +
          (inTexto.value.trim() ? '<p class="txt">' + esc(inTexto.value) + '</p>' : '') +
          mediaItems.map((m) => '<div><code>' + esc(m) + '</code></div>').join('');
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
          inTexto.value = orig.texto || '';
          chkGif.checked = orig.mostrar_gif;
          mediaItems.splice(0, mediaItems.length, ...mediaSinHtml(orig.bloques_media));
          media.pintar();
          statusEd.textContent = 'Original cargado en el editor. Pulsa Guardar para confirmarlo en Supabase.';
        } }, 'Restaurar original')
      ),
      el('div', { class: 'card' },
        el('label', { class: 'lbl' }, 'Título'), inTitulo,
        el('label', { class: 'lbl' }, 'Texto adicional'), inTexto,
        el('div', { class: 'toolbar' },
          el('label', null, chkGif, ' Mostrar GIF (desmarcar = NOGIF)'),
          el('label', null, chkVisible, ' Visible para alumnos')
        )
      ),
      el('div', { class: 'card' },
        el('h3', null, 'Recursos'),
        el('p', { class: 'muted' }, 'Formato: i:imagen.jpg · a:audio (sin extensión) · v:video (sin .mp4) · s:sticker.webp · d:archivo.pdf|Etiqueta · n:Nota'),
        media.nodo,
        zonaSubida(el, client, mediaItems, media.pintar, statusEd, describirError)
      ),
      prevBox,
      el('div', { class: 'toolbar' },
        el('button', { type: 'button', class: 'btn', onclick: async () => {
          const titulo = inTitulo.value.trim();
          if (!titulo) { statusEd.className = 'notice is-bad'; statusEd.textContent = 'El título no puede estar vacío.'; return; }
          const payload = {
            numero: tema.numero,
            titulo,
            texto: inTexto.value.trim() || null,
            mostrar_gif: chkGif.checked,
            bloques_media: mediaItems.slice(),
            visible: chkVisible.checked,
            updated_by: emailOwn(own),
            updated_at: new Date().toISOString(),
            eliminado_at: null
          };
          try {
            await guardarTema(client, tema, payload);
            await guardarClaveConfig(client, 'fuente_contenido', 'supabase', own);
            statusEd.className = 'muted';
            statusEd.textContent = 'Guardado en Supabase. Los alumnos lo verán al recargar el curso.';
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
          el('td', { 'data-label': '' }, i === 0 ? el('em', { class: 'muted' }, 'actual') :
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => restaurarVersion(f, tema, client, statusH, ctx, volverLista) }, 'Restaurar'))
        )))
      )));
    } catch (err) {
      statusH.className = 'notice is-bad';
      statusH.textContent = describirError(err);
    }
  }

  async function restaurarVersion(entrada, tema, client, statusH, ctx, volverLista) {
    const { describirError, own } = ctx;
    const snap = entrada.estado_nuevo || entrada.estado_anterior;
    if (!snap) { alert('Esta entrada no tiene instantánea.'); return; }
    if (!confirm('¿Restaurar la versión del ' + fecha(entrada.created_at) + '?')) return;
    try {
      await guardarTema(client, tema, {
        titulo: snap.titulo,
        texto: snap.texto || null,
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

  window.AdminEditorTemas = { render };
})();
