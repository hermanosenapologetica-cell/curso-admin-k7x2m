/* admin/auxiliares.js — Vista de Auxiliares y control global. */
(function () {
  'use strict';
  const fecha = (v) => { const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }); };

  async function render(box, ctx) {
    const { client, el, own, describirError } = ctx;
    box.replaceChildren(el('h2', null, 'Auxiliares'), el('p', { class: 'lead' }, 'Solo el superadministrador puede gestionar esta lista.'));

    if (own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede gestionar auxiliares.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' });
    const tbody = el('tbody');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Correo', 'Estado', 'Alta', 'Acciones'].map(h => el('th', { scope: 'col' }, h)))),
      tbody);

    const checkGlobal = el('input', { type: 'checkbox' });
    const globalLabel = el('label', null, checkGlobal, ' Habilitar auxiliares en todo el sistema');
    const globalBox = el('div', { class: 'card', style: 'margin-bottom:1rem' }, el('h3', null, 'Interruptor global'), globalLabel, status);

    checkGlobal.addEventListener('change', async () => {
      try { await window.GestionUsuarios.toggleAuxiliaresGlobal(client, checkGlobal.checked); status.textContent = 'Interruptor actualizado.'; }
      catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); checkGlobal.checked = !checkGlobal.checked; }
    });

    const nombre = el('input', { type: 'text', placeholder: 'Nombre', required: true });
    const email = el('input', { type: 'email', placeholder: 'Correo (Google)', required: true });
    const form = el('form', { class: 'card', style: 'margin-bottom:1rem' },
      el('h3', null, 'Añadir auxiliar'),
      el('div', { class: 'toolbar' }, nombre, email),
      el('button', { type: 'submit', class: 'btn' }, 'Guardar')
    );

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await window.GestionUsuarios.crearUsuario(client, { email: email.value, nombre: nombre.value, rol: 'auxiliar' });
        status.textContent = 'Auxiliar creado.';
        form.reset();
        await cargar();
      } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
    });

    async function cargar() {
      const { data, error } = await client.from('usuarios_autorizados').select('id,nombre,email,activo,creado_en').eq('rol', 'auxiliar').order('creado_en', { ascending: false });
      if (error) { status.className = 'notice is-bad'; status.textContent = describirError(error); return; }
      tbody.replaceChildren(...(data || []).map(r => el('tr', null,
        el('td', { 'data-label': 'Nombre' }, r.nombre || '—'),
        el('td', { 'data-label': 'Correo' }, r.email),
        el('td', { 'data-label': 'Estado' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
          try { await window.GestionUsuarios.toggleActivo(client, r.id, !r.activo); await cargar(); }
          catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
        } }, r.activo ? 'Activo' : 'Inactivo')),
        el('td', { 'data-label': 'Alta' }, fecha(r.creado_en)),
        el('td', { 'data-label': 'Acciones' },
          el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            const nuevo = prompt('Nuevo nombre para ' + r.email, r.nombre || '');
            if (nuevo && nuevo.trim()) {
              try { await window.GestionUsuarios.actualizarUsuario(client, r.id, { nombre: nuevo.trim() }); await cargar(); }
              catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
            }
          } }, 'Nombre'),
          ' ',
          el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            const nuevo = prompt('Nuevo correo para ' + r.email + '\n\nADVERTENCIA: Debe coincidir con la cuenta de Google que usará esta persona. Si cambias el correo, perderá acceso con su cuenta anterior.', r.email);
            if (nuevo && nuevo.trim() && nuevo.trim() !== r.email) {
              try { await window.GestionUsuarios.actualizarUsuario(client, r.id, { email: nuevo.trim() }); await cargar(); }
              catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
            }
          } }, 'Correo'),
          ' ',
          el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            try { await window.GestionUsuarios.copiarAlPortapapeles(r.email); status.textContent = 'Correo copiado: ' + r.email; }
            catch (err) { status.className = 'notice is-bad'; status.textContent = 'No se pudo copiar: ' + err.message; }
          } }, 'Copiar'),
          ' ',
          el('button', { class: 'btn btn-ghost btn-sm', style: 'color:#b3261e;', onclick: async () => {
            if (confirm('¿Eliminar definitivamente a ' + r.email + '?')) {
              try { await window.GestionUsuarios.eliminarUsuario(client, r.id); await cargar(); }
              catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
            }
          } }, 'Borrar')
        )
      )));
    }

    const activoGlobal = await window.GestionUsuarios.leerAuxiliaresGlobal(client);
    checkGlobal.checked = !!activoGlobal;

    box.append(globalBox, form, el('div', { class: 'tablewrap' }, tabla));
    await cargar();
  }
  window.AdminAuxiliares = { render };
})();
