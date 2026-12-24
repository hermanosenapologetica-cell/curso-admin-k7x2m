/* admin/historial.js — Auditoría global y Papelera de recuperación. Solo superadmin. */
(function () {
  'use strict';

  const fecha = (v) => {
    if (!v) return '—';
    const d = new Date(v);
    return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  };

  const CORREO_SUPERADMIN = 'hermanosenapologetica@gmail.com';
  function esEdgarSuperadmin(own) {
    const correo = String((own && own.fila && own.fila.email) || (own && own.email) || '').trim().toLowerCase();
    return !!own && own.rol === 'superadmin' && correo === CORREO_SUPERADMIN;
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
      throw new Error('No se completó ' + descripcion + ': Supabase no afectó ninguna fila (revisa permisos/RLS o que el registro exista).');
    }
    return res.data;
  }

  async function render(box, ctx) {
    const { client, el, own, config: C, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Historial y Papelera'),
      el('p', { class: 'lead' }, 'Registro de actividad importante, versiones anteriores y recuperación de usuarios o temas eliminados.')
    );

    if (!esEdgarSuperadmin(own)) {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede consultar el historial y restaurar elementos.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' }, 'Cargando registros…');
    const secUsuarios = el('section', { class: 'card', style: 'margin-bottom:1rem;' });
    const secTemas = el('section', { class: 'card', style: 'margin-bottom:1rem;' });
    const secAudit = el('section', { class: 'card' });
    box.append(status, secUsuarios, secTemas, secAudit);

    async function cargarTodo() {
      status.className = 'muted';
      status.textContent = 'Cargando historial y papelera…';

      // 1. Usuarios en papelera
      try {
        const { data: uDel, error: eU } = await client
          .from(C.TABLA_USUARIOS)
          .select('id,email,nombre,rol,eliminado_at,eliminado_por')
          .not('eliminado_at', 'is', null)
          .order('eliminado_at', { ascending: false })
          .limit(100);
        if (eU) throw eU;
        const listaU = uDel || [];
        secUsuarios.replaceChildren(
          el('h3', null, 'Usuarios en papelera (' + listaU.length + ')'),
          listaU.length === 0
            ? el('p', { class: 'muted' }, 'No hay usuarios eliminados.')
            : el('div', { class: 'tablewrap' }, el('table', { class: 'tabla' },
                el('thead', null, el('tr', null, ...['Nombre', 'Correo', 'Rol', 'Eliminado', 'Acción'].map(h => el('th', null, h)))),
                el('tbody', null, ...listaU.map(r => el('tr', null,
                  el('td', { 'data-label': 'Nombre' }, r.nombre || '—'),
                  el('td', { 'data-label': 'Correo' }, r.email),
                  el('td', { 'data-label': 'Rol' }, r.rol || '—'),
                  el('td', { 'data-label': 'Eliminado' }, fecha(r.eliminado_at)),
                  el('td', { 'data-label': 'Acción' }, el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
                    if (!confirm('¿Restaurar y reactivar a ' + r.email + '?')) return;
                    try {
                      const q = r.id
                        ? client.from(C.TABLA_USUARIOS).update({ eliminado_at: null, eliminado_por: null, activo: true }).eq('id', r.id)
                        : client.from(C.TABLA_USUARIOS).update({ eliminado_at: null, eliminado_por: null, activo: true }).eq('email', r.email);
                      verificarFilasAfectadas(await q.select('id'), 'la restauración del usuario');
                      await cargarTodo();
                    } catch (err) { alert(describirError(err)); }
                  } }, 'Restaurar'))
                )))
              ))
        );
      } catch (err) {
        secUsuarios.replaceChildren(el('h3', null, 'Usuarios en papelera'), el('p', { class: 'notice is-bad' }, describirError(err)));
      }

      // 2. Temas en papelera
      try {
        const { data: tDel, error: eT } = await client
          .from('curso_temas')
          .select('id,numero,titulo,eliminado_at,eliminado_por')
          .not('eliminado_at', 'is', null)
          .order('eliminado_at', { ascending: false })
          .limit(100);
        if (eT) throw eT;
        const listaT = tDel || [];
        secTemas.replaceChildren(
          el('h3', null, 'Temas en papelera (' + listaT.length + ')'),
          listaT.length === 0
            ? el('p', { class: 'muted' }, 'No hay temas eliminados.')
            : el('div', { class: 'tablewrap' }, el('table', { class: 'tabla' },
                el('thead', null, el('tr', null, ...['Número', 'Título', 'Eliminado', 'Acción'].map(h => el('th', null, h)))),
                el('tbody', null, ...listaT.map(t => el('tr', null,
                  el('td', { 'data-label': 'Número' }, String(t.numero)),
                  el('td', { 'data-label': 'Título' }, t.titulo || '—'),
                  el('td', { 'data-label': 'Eliminado' }, fecha(t.eliminado_at)),
                  el('td', { 'data-label': 'Acción' }, el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
                    if (!confirm('¿Restaurar el Tema ' + t.numero + '?')) return;
                    try {
                      verificarFilasAfectadas(await client.from('curso_temas')
                        .update({ eliminado_at: null, eliminado_por: null, updated_by: own.fila.email + ' (restauración)' })
                        .eq('id', t.id)
                        .select('id,numero'), 'la restauración del tema ' + t.numero);
                      await cargarTodo();
                    } catch (err) { alert(describirError(err)); }
                  } }, 'Restaurar'))
                )))
              ))
        );
      } catch (err) {
        secTemas.replaceChildren(el('h3', null, 'Temas en papelera'), el('p', { class: 'notice is-bad' }, describirError(err)));
      }

      // 3. Bitácora global de auditoría (curso_historial)
      try {
        const { data: hist, error: eH } = await client
          .from('curso_historial')
          .select('id,tabla,registro_id,accion,estado_anterior,estado_nuevo,usuario_email,created_at')
          .order('created_at', { ascending: false })
          .limit(60);
        if (eH) throw eH;
        const filas = hist || [];
        secAudit.replaceChildren(
          el('h3', null, 'Bitácora de operaciones (' + filas.length + ' recientes)'),
          filas.length === 0
            ? el('p', { class: 'muted' }, 'Aún no hay operaciones registradas.')
            : el('div', { class: 'tablewrap' }, el('table', { class: 'tabla' },
                el('thead', null, el('tr', null, ...['Fecha', 'Tabla', 'Acción', 'Detalle', 'Usuario', 'Recuperar'].map(h => el('th', null, h)))),
                el('tbody', null, ...filas.map(f => {
                  const snap = f.estado_anterior || f.estado_nuevo || {};
                  let detalle = f.registro_id;
                  if (f.tabla === 'curso_temas') detalle = 'Tema ' + (snap.numero || '?') + ': ' + (snap.titulo || '');
                  else if (f.tabla === 'usuarios_autorizados') detalle = snap.email || f.registro_id;
                  else if (f.tabla === 'curso_config' || f.tabla === 'configuracion_sistema') detalle = snap.clave || f.registro_id;
                  const puedeDeshacer = (f.tabla === 'curso_temas' || f.tabla === 'curso_config') && !!f.estado_anterior;
                  return el('tr', null,
                    el('td', { 'data-label': 'Fecha' }, fecha(f.created_at)),
                    el('td', { 'data-label': 'Tabla' }, f.tabla),
                    el('td', { 'data-label': 'Acción' }, el('span', { class: 'badge ' + (f.accion === 'SOFT_DELETE' || f.accion === 'DELETE' ? 'off' : 'ok') }, f.accion)),
                    el('td', { 'data-label': 'Detalle' }, detalle),
                    el('td', { 'data-label': 'Usuario' }, f.usuario_email || '—'),
                    el('td', { 'data-label': 'Recuperar' }, puedeDeshacer
                      ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
                          if (!confirm('¿Revertir "' + detalle + '" al estado anterior a esta operación?')) return;
                          try {
                            const ant = f.estado_anterior;
                            if (f.tabla === 'curso_temas') {
                              const pBase = {
                                numero: ant.numero, titulo: ant.titulo, texto: ant.texto || null,
                                mostrar_gif: ant.mostrar_gif !== false, bloques_media: ant.bloques_media || [],
                                visible: ant.visible !== false, eliminado_at: null, eliminado_por: null,
                                updated_by: own.fila.email + ' (deshacer)', updated_at: new Date().toISOString()
                              };
                              const pFull = Object.assign({}, pBase, {
                                titulo_html: ant.titulo_html || null,
                                texto_html: ant.texto_html || null,
                                estilos: ant.estilos || {},
                                html_especial: ant.html_especial || null
                              });
                              // Sin fallback silencioso: si falta una columna
                              // enriquecida, error de migración incompleta.
                              verificarFilasAfectadas(
                                await client.from('curso_temas').upsert(pFull, { onConflict: 'numero' }).select('id,numero'),
                                'la reversión del tema ' + ant.numero);
                            } else if (f.tabla === 'curso_config') {
                              verificarFilasAfectadas(await client.from('curso_config').upsert({
                                clave: ant.clave || f.registro_id, valor: ant.valor,
                                updated_by: own.fila.email + ' (deshacer)', updated_at: new Date().toISOString()
                              }, { onConflict: 'clave' }).select('clave'), 'la reversión de la configuración');
                            }
                            await cargarTodo();
                          } catch (err) { alert(describirError(err)); }
                        } }, 'Deshacer')
                      : el('span', { class: 'muted' }, '—'))
                  );
                }))
              ))
        );
        status.textContent = 'Auditoría actualizada.';
      } catch (err) {
        secAudit.replaceChildren(el('h3', null, 'Bitácora'), el('p', { class: 'notice is-bad' }, describirError(err)));
        status.textContent = 'Error al cargar auditoría.';
      }
    }

    await cargarTodo();
  }

  window.AdminHistorial = { render };
})();
