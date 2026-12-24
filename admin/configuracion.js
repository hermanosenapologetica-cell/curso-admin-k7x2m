/* admin/configuracion.js — Vista de Configuración general del curso y panel. */
(function () {
  'use strict';
  const SUPER = 'hermanosenapologetica@gmail.com';

  async function render(box, ctx) {
    const { client, el, own, config: C, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Configuración'),
      el('p', { class: 'lead' }, 'Ajustes generales del curso y del panel. Solo el superadministrador puede acceder.')
    );

    if (own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede acceder a la configuración.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' });
    const statusCurso = el('p', { class: 'muted', role: 'status' });
    const checkAux = el('input', { type: 'checkbox' });
    const inTitulo = el('input', { type: 'text', class: 'inp', placeholder: 'Curso Desarrollo Administradores' });
    const inSubtitulo = el('input', { type: 'text', class: 'inp', placeholder: 'Mini tutoriales autodidactas' });

    async function cargar() {
      const activo = await window.GestionUsuarios.leerAuxiliaresGlobal(client);
      checkAux.checked = !!activo;
      status.textContent = 'Estado actual: ' + (activo ? 'Auxiliares habilitados' : 'Auxiliares deshabilitados') + '.';

      try {
        const { data, error } = await client.from('curso_config').select('clave,valor').in('clave', ['titulo_curso', 'subtitulo_curso']);
        if (error) throw error;
        const mapa = {};
        (data || []).forEach((r) => { mapa[r.clave] = r.valor; });
        inTitulo.value = typeof mapa.titulo_curso === 'string' ? mapa.titulo_curso : 'Curso Desarrollo Administradores';
        inSubtitulo.value = typeof mapa.subtitulo_curso === 'string' ? mapa.subtitulo_curso : 'Mini tutoriales autodidactas';
        btnGuardar.disabled = false;
        statusCurso.className = 'muted'; statusCurso.textContent = '';
      } catch (err) {
        // Sin lectura confiable no se ofrece guardar (evita pisar valores reales con textos por defecto).
        btnGuardar.disabled = true;
        statusCurso.className = 'notice is-bad';
        statusCurso.textContent = 'No se pudo leer el encabezado actual; Guardar queda deshabilitado. ' + describirError(err);
      }
    }

    checkAux.addEventListener('change', async () => {
      try {
        await window.GestionUsuarios.toggleAuxiliaresGlobal(client, checkAux.checked);
        status.textContent = 'Actualizado: ' + (checkAux.checked ? 'Auxiliares habilitados' : 'Auxiliares deshabilitados') + '.';
      } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); checkAux.checked = !checkAux.checked; }
    });

    const btnGuardar = el('button', { type: 'button', class: 'btn', disabled: true, onclick: async () => {
          statusCurso.className = 'muted'; statusCurso.textContent = 'Guardando…';
          try {
            const ahora = new Date().toISOString();
            const { data, error: e1 } = await client.from('curso_config').upsert([
              { clave: 'titulo_curso', valor: inTitulo.value.trim() || 'Curso Desarrollo Administradores', updated_by: SUPER, updated_at: ahora },
              { clave: 'subtitulo_curso', valor: inSubtitulo.value.trim() || 'Mini tutoriales autodidactas', updated_by: SUPER, updated_at: ahora }
            ], { onConflict: 'clave' }).select('clave');
            if (e1) throw e1;
            if (!data || data.length < 2) throw new Error('No se guardaron ambas claves del encabezado.');
            statusCurso.textContent = 'Encabezado guardado en Supabase.';
          } catch (err) { statusCurso.className = 'notice is-bad'; statusCurso.textContent = describirError(err); }
        } }, 'Guardar encabezado');

    const cardCurso = el('section', { class: 'card' },
      el('h3', null, 'Encabezado general del curso'),
      el('label', { class: 'lbl' }, 'Título principal'), inTitulo,
      el('label', { class: 'lbl' }, 'Subtítulo'), inSubtitulo,
      el('div', { class: 'toolbar' },
        btnGuardar,
        el('a', { class: 'btn btn-ghost', href: 'index.html?editar=1', style: 'text-decoration:none;' }, '✏️ Abrir editor visual en la página del curso')
      ),
      statusCurso
    );

    const cardAux = el('section', { class: 'card' },
      el('h3', null, 'Auxiliares'),
      el('label', null, checkAux, ' Habilitar acceso de auxiliares en todo el sistema'),
      status
    );

    const cardVersion = el('section', { class: 'card' },
      el('h3', null, 'Seguridad y versión'),
      el('p', null, 'Sistema completo con RLS estricto, editor WYSIWYG directo, Storage privado con URLs firmadas cada 300 s e historial de versiones.'),
      el('p', { class: 'muted' }, 'Superadministrador único: ' + SUPER),
      el('p', { class: 'muted' }, 'Proyecto: ' + C.SUPABASE_URL)
    );

    box.append(el('div', { class: 'cards' }, cardCurso, cardAux, cardVersion));
    await cargar();
  }
  window.AdminConfiguracion = { render };
})();
