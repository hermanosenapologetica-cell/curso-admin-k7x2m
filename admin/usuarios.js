/* admin/usuarios.js — Gestión completa de usuarios autorizados.
 * Consulta general + CRUD reservado exclusivamente al superadministrador.
 */
(function () {
  'use strict';

  const SUPER = 'hermanosenapologetica@gmail.com';
  const ROLES_ASIGNABLES = [
    ['alumno', 'Alumno (solo consulta del curso)'],
    ['administrador', 'Administrador nuevo'],
    ['admin_old', 'Admin Old'],
    ['auxiliar', 'Auxiliar'],
    ['directivo', 'Directivo (solo consulta)'],
    ['consulta', 'Consulta']
  ];

  const fecha = (v) => {
    if (!v) return '—';
    const d = new Date(v);
    return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  };

  function ficha(el, f) {
    return el('dl', { class: 'dl' },
      el('dt', null, 'Nombre'), el('dd', null, f.nombre || '—'),
      el('dt', null, 'Correo'), el('dd', null, f.email || '—'),
      el('dt', null, 'Rol'), el('dd', null, f.rol || '—'),
      el('dt', null, 'Activo'), el('dd', null, f.activo === true ? 'Sí' : 'No'),
      el('dt', null, 'Alta'), el('dd', null, fecha(f.creado_en || f.created_at)));
  }

  async function render(box, ctx) {
    const { client, el, own, config: C, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Usuarios autorizados'),
      el('p', { class: 'lead' }, own.rol === 'superadmin'
        ? 'Administra alumnos, administradores, directivos y auxiliares. Evita duplicados y protege la cuenta principal.'
        : 'Consulta de tu propio registro. La lista completa se reserva al superadministrador.')
    );

    if (own.rol !== 'superadmin') {
      box.append(
        el('section', { class: 'card' }, el('h3', null, 'Tu registro'), own.fila ? ficha(el, own.fila) : el('p', null, 'Sin datos.'))
      );
      return;
    }

    let rows = [];
    const status = el('p', { class: 'muted', role: 'status' }, 'Cargando usuarios…');

    const inNom = el('input', { type: 'text', placeholder: 'Nombre completo', required: true });
    const inEmail = el('input', { type: 'email', placeholder: 'Correo Google', required: true });
    const inRol = el('select', { 'aria-label': 'Rol del usuario' },
      ...ROLES_ASIGNABLES.map(([v, txt]) => el('option', { value: v }, txt))
    );
    const btnGuardarAlta = el('button', { type: 'submit', class: 'btn' }, 'Agregar usuario');
    const formAlta = el('form', { class: 'card', style: 'margin-bottom:1rem;' },
      el('h3', null, 'Autorizar nuevo usuario o alumno'),
      el('div', { class: 'toolbar' }, inNom, inEmail, inRol, btnGuardarAlta)
    );
    formAlta.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btnGuardarAlta.disabled) return;
      btnGuardarAlta.disabled = true;
      status.className = 'muted';
      status.textContent = 'Registrando usuario…';
      try {
        await window.GestionUsuarios.crearUsuario(client, {
          email: inEmail.value,
          nombre: inNom.value,
          rol: inRol.value
        });
        formAlta.reset();
        status.textContent = 'Usuario autorizado correctamente.';
        await cargar();
      } catch (err) {
        status.className = 'notice is-bad';
        status.textContent = describirError(err);
      } finally { btnGuardarAlta.disabled = false; }
    });

    // --- Bloque de carga masiva ---
    const masivaBox = el('div', { class: 'card', style: 'display:none; margin-bottom:1rem;' });
    const selRolMasivo = el('select', { 'aria-label': 'Rol para carga masiva' },
      ...ROLES_ASIGNABLES.filter(([v]) => v !== 'administrador').map(([v, txt]) => el('option', { value: v }, txt))
    );
    const textareaMasivo = el('textarea', { rows: 6, placeholder: 'correo1@gmail.com\nNombre Apellido, correo2@gmail.com', style: 'width:100%; font:inherit; padding:.5rem; margin-top:.5rem;' });
    const btnPrevMasivo = el('button', { type: 'button', class: 'btn btn-ghost' }, 'Vista previa');
    const btnConfirmMasivo = el('button', { type: 'button', class: 'btn', style: 'display:none;' }, 'Confirmar y guardar');
    const masivaStatus = el('p', { class: 'muted', role: 'status' });
    const masivaLista = el('div', { style: 'margin-top:.5rem;' });
    let validosPendientes = [];

    masivaBox.append(
      el('h3', null, 'Carga masiva (lista de alumnos o usuarios)'),
      el('p', { class: 'muted', style: 'font-size:.88rem;' }, 'Para Administradores nuevos usa la pestaña «Administradores nuevos» (donde se confirma la evidencia de apologista).'),
      el('div', { class: 'toolbar' }, el('label', null, 'Rol asignado: '), selRolMasivo),
      textareaMasivo,
      el('div', { class: 'toolbar' }, btnPrevMasivo, btnConfirmMasivo),
      masivaStatus,
      masivaLista
    );

    const btnMostrarMasiva = el('button', { type: 'button', class: 'btn btn-ghost', style: 'margin-bottom:1rem;' }, 'Carga masiva de lista');
    btnMostrarMasiva.addEventListener('click', () => { masivaBox.style.display = masivaBox.style.display === 'none' ? 'block' : 'none'; });

    selRolMasivo.addEventListener('change', () => {
      validosPendientes = [];
      btnConfirmMasivo.style.display = 'none';
      btnConfirmMasivo.disabled = true;
      masivaLista.replaceChildren();
      masivaStatus.className = 'muted';
      masivaStatus.textContent = 'Rol modificado. Vuelve a validar.';
    });

    textareaMasivo.addEventListener('input', () => {
      validosPendientes = [];
      btnConfirmMasivo.style.display = 'none';
      btnConfirmMasivo.disabled = true;
      masivaLista.replaceChildren();
      masivaStatus.className = 'muted';
      masivaStatus.textContent = 'Texto modificado. Vuelve a validar.';
    });

    btnPrevMasivo.addEventListener('click', async () => {
      btnPrevMasivo.disabled = true;
      btnConfirmMasivo.disabled = true;
      btnConfirmMasivo.style.display = 'none';
      masivaLista.replaceChildren();
      masivaStatus.className = 'muted';
      masivaStatus.textContent = 'Validando…';
      try {
        const res = await window.GestionUsuarios.previsualizarCargaMasiva(client, textareaMasivo.value, selRolMasivo.value, { origen_registro: 'rodo_meta' });
        validosPendientes = res.validos;
        const parts = [el('p', null, 'Válidos: ' + res.validos.length)];
        if (res.invalidos.length) parts.push(el('p', { style: 'color:#b3261e;' }, 'Inválidos: ' + res.invalidos.join(', ')));
        if (res.duplicados.length) parts.push(el('p', { style: 'color:#b3261e;' }, 'Duplicados: ' + res.duplicados.join(', ')));
        if (res.validos.length > 0) {
          const ul = el('ul'); res.validos.forEach(v => ul.appendChild(el('li', null, (v.nombre ? v.nombre + ' · ' : '') + v.email)));
          parts.push(el('p', null, 'Se agregarán con rol «' + selRolMasivo.value + '»:'), ul);
          btnConfirmMasivo.disabled = false;
          btnConfirmMasivo.style.display = 'inline-block';
        }
        masivaLista.append(...parts);
        masivaStatus.textContent = 'Revisa y confirma.';
      } catch (err) {
        validosPendientes = [];
        masivaStatus.className = 'notice is-bad';
        masivaStatus.textContent = describirError(err);
      } finally {
        btnPrevMasivo.disabled = false;
      }
    });

    btnConfirmMasivo.addEventListener('click', async () => {
      if (validosPendientes.length === 0) return;
      btnPrevMasivo.disabled = true;
      btnConfirmMasivo.disabled = true;
      masivaStatus.className = 'muted';
      masivaStatus.textContent = 'Guardando…';
      try {
        const res = await window.GestionUsuarios.confirmarCargaMasiva(client, validosPendientes);
        if (res.error) {
          masivaStatus.className = 'notice is-bad';
          masivaStatus.textContent = 'Error: ' + res.error;
          return;
        }
        const fallos = res.errores || [];
        masivaStatus.className = fallos.length ? 'notice is-bad' : 'muted';
        masivaStatus.textContent = 'Agregados: ' + res.agregados + '.'
          + (fallos.length ? ' No se agregaron: ' + fallos.map((f) => f.email + ' (' + f.error + ')').join(', ') + '.' : '');
        validosPendientes = [];
        btnConfirmMasivo.style.display = 'none';
        masivaLista.replaceChildren();
        textareaMasivo.value = '';
        await cargar();
      } catch (err) {
        masivaStatus.className = 'notice is-bad';
        masivaStatus.textContent = describirError(err);
      } finally {
        btnPrevMasivo.disabled = false;
        btnConfirmMasivo.disabled = false;
      }
    });

    const q = el('input', { type: 'search', placeholder: 'Buscar por nombre o correo', 'aria-label': 'Buscar usuarios' });
    const fRol = el('select', { 'aria-label': 'Filtrar por rol' }, el('option', { value: '' }, 'Todos los roles'));
    const fAct = el('select', { 'aria-label': 'Filtrar por estado' },
      el('option', { value: '' }, 'Todos los estados'),
      el('option', { value: 'si' }, 'Activos'),
      el('option', { value: 'no' }, 'Inactivos'),
      el('option', { value: 'papelera' }, 'En papelera'));
    const btn = el('button', { type: 'button', class: 'btn btn-primary', id: 'btn-actualizar-permisos' }, 'ACTUALIZAR');
    const tbody = el('tbody');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Correo', 'Rol', 'Estado', 'Alta', 'Acciones'].map((h) => el('th', { scope: 'col' }, h)))),
      tbody);

    box.append(
      formAlta,
      btnMostrarMasiva,
      masivaBox,
      el('div', { class: 'toolbar' }, q, fRol, fAct, btn),
      status,
      el('div', { class: 'tablewrap' }, tabla)
    );

    function paint() {
      const t = q.value.trim().toLowerCase();
      const verPapelera = fAct.value === 'papelera';
      const vis = rows.filter((r) => {
        const enPapelera = !!r.eliminado_at;
        if (verPapelera && !enPapelera) return false;
        if (!verPapelera && enPapelera) return false;
        if (t && !String(r.nombre || '').toLowerCase().includes(t) && !String(r.email || '').toLowerCase().includes(t)) return false;
        if (fRol.value && r.rol !== fRol.value) return false;
        if (fAct.value === 'si' && r.activo !== true) return false;
        if (fAct.value === 'no' && r.activo === true) return false;
        return true;
      });

      tbody.replaceChildren(...vis.map((r) => {
        const esSuperRow = String(r.email || '').trim().toLowerCase() === SUPER;
        const clave = r.id || r.email;
        const enPap = !!r.eliminado_at;

        const celdaAcciones = el('td', { 'data-label': 'Acciones' });
        if (esSuperRow) {
          celdaAcciones.append(el('span', { class: 'badge ok' }, 'Cuenta protegida'));
        } else if (enPap) {
          celdaAcciones.append(
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
              if (!confirm('¿Restaurar a ' + r.email + '?')) return;
              try {
                await window.GestionUsuarios.restaurarUsuario(client, clave);
                status.className = 'muted';
                status.textContent = 'Usuario restaurado: ' + r.email;
                await cargar();
              } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
            } }, 'Restaurar')
          );
        } else {
          celdaAcciones.append(
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
              try { await window.GestionUsuarios.toggleActivo(client, clave, !r.activo); await cargar(); }
              catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
            } }, r.activo ? 'Desactivar' : 'Activar'),
            ' ',
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
              const nuevo = prompt('Nuevo nombre para ' + r.email, r.nombre || '');
              if (nuevo !== null && nuevo.trim()) {
                try { await window.GestionUsuarios.actualizarUsuario(client, clave, { nombre: nuevo.trim() }); await cargar(); }
                catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
              }
            } }, 'Nombre'),
            ' ',
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
              const nuevo = prompt('Nuevo correo Google para ' + r.email, r.email);
              if (nuevo && nuevo.trim() && nuevo.trim() !== r.email) {
                try { await window.GestionUsuarios.actualizarUsuario(client, clave, { email: nuevo.trim() }); await cargar(); }
                catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
              }
            } }, 'Correo'),
            ' ',
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
              try { await window.GestionUsuarios.copiarAlPortapapeles(r.email); status.textContent = 'Correo copiado: ' + r.email; }
              catch (err) { status.className = 'notice is-bad'; status.textContent = 'No se pudo copiar: ' + err.message; }
            } }, 'Copiar'),
            ' ',
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
              const rolNuevo = prompt('Nuevo rol (alumno, admin, admin_old, auxiliar, directivo, consulta):', r.rol || 'alumno');
              if (rolNuevo && rolNuevo.trim()) {
                const rn = rolNuevo.trim().toLowerCase();
                if (!['alumno', 'admin', 'administrador', 'admin_nuevo', 'admin_old', 'auxiliar', 'directivo', 'consulta', 'usuario'].includes(rn)) {
                  alert('Rol no válido.');
                  return;
                }
                const mapaAp = { admin: 'admin_nuevo', administrador: 'admin_nuevo', admin_nuevo: 'admin_nuevo', admin_old: 'admin_old', auxiliar: 'auxiliar', directivo: 'directivo' };
                try {
                  await window.GestionUsuarios.actualizarUsuario(client, clave, {
                    rol: rn,
                    apartado: mapaAp[rn] || 'sin_clasificar',
                    puede_editar_contenido: false
                  });
                  await cargar();
                } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
              }
            } }, 'Rol'),
            ' ',
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'color:#b3261e;', onclick: async () => {
              if (confirm('¿Enviar a papelera a ' + r.email + '? Podrás restaurarlo desde el filtro "En papelera" o Historial.')) {
                try { await window.GestionUsuarios.eliminarUsuario(client, clave); await cargar(); }
                catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
              }
            } }, 'Papelera')
          );
        }

        return el('tr', null,
          el('td', { 'data-label': 'Nombre' }, r.nombre || '—'),
          el('td', { 'data-label': 'Correo' }, r.email || '—'),
          el('td', { 'data-label': 'Rol' }, r.rol || '—'),
          el('td', { 'data-label': 'Estado' }, el('span', { class: 'badge ' + (enPap ? 'off' : (r.activo === true ? 'ok' : 'off')) }, enPap ? 'Papelera' : (r.activo === true ? 'Activo' : 'Inactivo'))),
          el('td', { 'data-label': 'Alta' }, fecha(r.creado_en || r.created_at)),
          celdaAcciones
        );
      }));

      if (!status.classList.contains('is-bad')) {
        const noEliminadosTotal = rows.filter((r) => !r.eliminado_at).length;
        status.textContent = rows.length === 0
          ? 'La consulta no devolvió filas.'
          : vis.length + ' mostrados · ' + noEliminadosTotal + ' no eliminados en total' + (rows.length >= C.MAX_USUARIOS ? ' (límite de ' + C.MAX_USUARIOS + ' filas alcanzado)' : '') + '.';
      }
    }

    async function cargar() {
      status.className = 'muted';
      status.textContent = 'Cargando usuarios…';
      const { data, error } = await client.from(C.TABLA_USUARIOS).select('*')
        .order('email').limit(C.MAX_USUARIOS);
      if (error) {
        rows = [];
        status.className = 'notice is-bad';
        status.textContent = describirError(error);
      } else {
        rows = data || [];
        const roles = [...new Set(rows.map((r) => r.rol).filter(Boolean))].sort();
        const rolSeleccionado = fRol.value;
        fRol.replaceChildren(el('option', { value: '' }, 'Todos los roles'), ...roles.map((r) => el('option', { value: r }, r)));
        fRol.value = roles.includes(rolSeleccionado) ? rolSeleccionado : '';
      }
      paint();
    }

    q.addEventListener('input', paint);
    fRol.addEventListener('change', paint);
    fAct.addEventListener('change', paint);
    btn.addEventListener('click', cargar);
    await cargar();
  }

  window.AdminUsuarios = { render };
})();
