/* admin/directivos.js — Vista de Directivos (consulta). */
(function () {
  'use strict';
  const fecha = (v) => { const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }); };

  async function render(box, ctx) {
    const { client, el, own, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Directivos'),
      el('p', { class: 'lead' }, 'Registro de directivos del curso. Acceso de consulta. Solo el superadministrador puede gestionar esta lista.')
    );

    const status = el('p', { class: 'muted', role: 'status' });
    const tbody = el('tbody');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Correo', 'Rol/Apartado', 'Estado', 'Alta', 'Acciones'].map(h => el('th', { scope: 'col' }, h)))),
      tbody
    );

    async function cargar() {
      status.className = 'muted'; status.textContent = 'Cargando…';
      const { data, error } = await client
        .from('usuarios_autorizados')
        .select('id,nombre,email,rol,apartado,activo,creado_en')
        .or('rol.eq.directivo,apartado.eq.directivo')
        .is('eliminado_at', null)
        .order('creado_en', { ascending: false });

      if (error) {
        // Si la tabla no tiene la columna 'apartado' aún (SQL no ejecutado), intentar solo por rol
        const { data: d2, error: e2 } = await client
          .from('usuarios_autorizados')
          .select('id,nombre,email,rol,activo,creado_en')
          .eq('rol', 'directivo')
          .order('creado_en', { ascending: false });
        if (e2) { status.className = 'notice is-bad'; status.textContent = describirError(e2); return; }
        pintarTabla(d2 || [], false);
        return;
      }
      pintarTabla(data || [], true);
    }

    function pintarTabla(rows, tieneApartado) {
      tbody.replaceChildren(...rows.map(r => el('tr', null,
        el('td', { 'data-label': 'Nombre' }, r.nombre || '—'),
        el('td', { 'data-label': 'Correo' }, r.email),
        el('td', { 'data-label': 'Rol/Apartado' }, tieneApartado ? `${r.rol || '—'} / ${r.apartado || '—'}` : (r.rol || '—')),
        el('td', { 'data-label': 'Estado' }, el('span', { class: 'badge ' + (r.activo ? 'ok' : 'off') }, r.activo ? 'Activo' : 'Inactivo')),
        el('td', { 'data-label': 'Alta' }, fecha(r.creado_en)),
        el('td', { 'data-label': 'Acciones' },
          own.rol === 'superadmin' ? el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            try { await window.GestionUsuarios.toggleActivo(client, r.id, !r.activo); await cargar(); }
            catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
          } }, r.activo ? 'Desactivar' : 'Activar') : el('em', { class: 'muted' }, 'Solo lectura')
        )
      )));
      status.textContent = rows.length + ' directivo(s) registrado(s).';
      if (rows.length === 0) status.textContent = 'No hay directivos registrados. Para agregar un directivo, usa el módulo Usuarios autorizados y asígnale el rol "directivo".';
    }

    if (own.rol === 'superadmin') {
      // Formulario para añadir directivo
      const nombre = el('input', { type: 'text', placeholder: 'Nombre', required: true });
      const email = el('input', { type: 'email', placeholder: 'Correo (Google)', required: true });
      const form = el('form', { class: 'card', style: 'margin-bottom:1rem' },
        el('h3', null, 'Registrar directivo'),
        el('p', { class: 'muted', style: 'font-size:.85rem;margin:0 0 .5rem;' }, 'Los directivos solo tienen acceso de consulta. No pueden editar contenido ni administrar usuarios.'),
        el('div', { class: 'toolbar' }, nombre, email),
        el('button', { type: 'submit', class: 'btn' }, 'Guardar')
      );
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        status.className = 'muted'; status.textContent = 'Guardando…';
        try {
          await window.GestionUsuarios.crearUsuario(client, { email: email.value, nombre: nombre.value, rol: 'directivo' });
          status.textContent = 'Directivo registrado.';
          form.reset();
          await cargar();
        } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
      });
      box.append(form);
    } else {
      box.append(el('div', { class: 'notice' }, 'Los directivos tienen acceso de consulta. Solo el superadministrador puede gestionar esta lista.'));
    }

    box.append(status, el('div', { class: 'tablewrap' }, tabla));
    await cargar();
  }

  window.AdminDirectivos = { render };
})();
