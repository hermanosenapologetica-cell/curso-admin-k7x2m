/* admin/directivos.js — Vista de Directivos (consulta). Solo superadmin gestiona esta lista. */
(function () {
  'use strict';
  const fecha = (v) => {
    if (!v) return '—';
    const d = new Date(v);
    return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  };

  async function render(box, ctx) {
    const { client, el, own, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Directivos'),
      el('p', { class: 'lead' }, 'Registro de directivos del curso. Acceso exclusivo de consulta. Solo el superadministrador puede gestionar esta lista.')
    );

    if (own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede gestionar directivos.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' });
    const tbody = el('tbody');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Correo', 'Estado', 'Alta', 'Acciones'].map(h => el('th', { scope: 'col' }, h)))),
      tbody
    );

    const nombre = el('input', { type: 'text', placeholder: 'Nombre completo (opcional)' });
    const email = el('input', { type: 'email', placeholder: 'Correo (Google)', required: true });
    const btnGuardar = el('button', { type: 'submit', class: 'btn' }, 'Guardar');
    const form = el('form', { class: 'card', style: 'margin-bottom:1rem' },
      el('h3', null, 'Registrar directivo'),
      el('p', { class: 'muted', style: 'font-size:.88rem;margin:0 0 .5rem;' }, 'Los directivos tienen acceso de consulta y nunca permisos de edición de contenido.'),
      el('div', { class: 'toolbar' }, nombre, email),
      btnGuardar
    );

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btnGuardar.disabled) return;
      btnGuardar.disabled = true;
      status.className = 'muted'; status.textContent = 'Guardando…';
      try {
        await window.GestionUsuarios.crearUsuario(client, { email: email.value, nombre: nombre.value.trim(), rol: 'directivo', apartado: 'directivo', puede_editar_contenido: false });
        status.textContent = 'Directivo registrado.';
        form.reset();
        await cargar();
      } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); } finally { btnGuardar.disabled = false; }
    });

    async function cargar() {
      status.className = 'muted'; status.textContent = 'Cargando…';
      let data, error;
      try {
        data = await window.GestionUsuarios.listarPorRoles(client, ['directivo']);
      } catch (e) { error = e; }
      if (error) { status.className = 'notice is-bad'; status.textContent = describirError(error); return; }

      tbody.replaceChildren(...(data || []).map(r => {
        const clave = r.id || r.email;
        return el('tr', null,
          el('td', { 'data-label': 'Nombre' }, r.nombre || '—'),
          el('td', { 'data-label': 'Correo' }, r.email),
          el('td', { 'data-label': 'Estado' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            try { await window.GestionUsuarios.toggleActivo(client, clave, !r.activo); await cargar(); }
            catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
          } }, r.activo ? 'Activo' : 'Inactivo')),
          el('td', { 'data-label': 'Alta' }, fecha(r.creado_en || r.created_at)),
          el('td', { 'data-label': 'Acciones' },
            el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
              const nuevo = prompt('Nuevo nombre para ' + r.email, r.nombre || '');
              if (nuevo && nuevo.trim()) {
                try { await window.GestionUsuarios.actualizarUsuario(client, clave, { nombre: nuevo.trim() }); await cargar(); }
                catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
              }
            } }, 'Nombre'),
            ' ',
            el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
              const nuevo = prompt('Nuevo correo Google para ' + r.email, r.email);
              if (nuevo && nuevo.trim() && nuevo.trim() !== r.email) {
                try { await window.GestionUsuarios.actualizarUsuario(client, clave, { email: nuevo.trim() }); await cargar(); }
                catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
              }
            } }, 'Correo'),
            ' ',
            el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
              try { await window.GestionUsuarios.copiarAlPortapapeles(r.email); status.textContent = 'Correo copiado: ' + r.email; }
              catch (err) { status.className = 'notice is-bad'; status.textContent = err.message; }
            } }, 'Copiar'),
            ' ',
            el('button', { class: 'btn btn-ghost btn-sm', style: 'color:#b3261e;', onclick: async () => {
              if (confirm('¿Enviar a papelera a ' + r.email + '?')) {
                try { await window.GestionUsuarios.eliminarUsuario(client, clave); await cargar(); }
                catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
              }
            } }, 'Borrar')
          )
        );
      }));
      status.textContent = (data || []).length + ' directivo(s) registrados.';
    }

    box.append(form, status, el('div', { class: 'tablewrap' }, tabla));
    await cargar();
  }

  window.AdminDirectivos = { render };
})();
