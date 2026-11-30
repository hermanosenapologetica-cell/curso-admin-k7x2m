/* admin/usuarios.js — Módulo de usuarios. SOLO LECTURA (únicamente .select()).
 * Columnas: id, email, nombre, rol, activo, creado_en (las 6 confirmadas).
 * Todo texto se inserta con textContent / nodos de texto, nunca con innerHTML.
 */
(function () {
  'use strict';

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
      el('dt', null, 'Alta'), el('dd', null, fecha(f.creado_en)));
  }

  async function render(box, ctx) {
    const { client, el, own, config: C, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Usuarios autorizados'),
      el('p', { class: 'lead' }, own.rol === 'superadmin'
        ? 'Lista completa de cuentas. El superadministrador puede activar, editar y enviar a papelera.'
        : 'Consulta de tu propio registro. La lista completa se reserva al superadministrador.')
    );

    if (own.rol !== 'superadmin') {
      box.append(
        el('div', { class: 'notice' }, 'La lista completa se reserva al superadministrador. ATENCION: la politica RLS actual permite que cualquier cuenta autenticada lea usuarios hasta que se aplique y verifique la migracion de seguridad.'),
        el('section', { class: 'card' }, el('h3', null, 'Tu registro'), own.fila ? ficha(el, own.fila) : el('p', null, 'Sin datos.'))
      );
      return;
    }

    let rows = [];
    const status = el('p', { class: 'muted', role: 'status' }, 'Cargando usuarios…');
    const q = el('input', { type: 'search', placeholder: 'Buscar por nombre o correo', 'aria-label': 'Buscar usuarios' });
    const fRol = el('select', { 'aria-label': 'Filtrar por rol' }, el('option', { value: '' }, 'Todos los roles'));
    const fAct = el('select', { 'aria-label': 'Filtrar por estado' },
      el('option', { value: '' }, 'Todos los estados'), el('option', { value: 'si' }, 'Activos'), el('option', { value: 'no' }, 'Inactivos'));
    const btn = el('button', { type: 'button', class: 'btn btn-ghost' }, 'Actualizar');
    const tbody = el('tbody');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Correo', 'Rol', 'Estado', 'Alta', 'Acciones'].map((h) => el('th', { scope: 'col' }, h)))),
      tbody);
    box.append(
      el('div', { class: 'toolbar' }, q, fRol, fAct, btn),
      status,
      el('div', { class: 'tablewrap' }, tabla)
    );

    function paint() {
      const t = q.value.trim().toLowerCase();
      const vis = rows.filter((r) =>
        (!t || String(r.nombre || '').toLowerCase().includes(t) || String(r.email || '').toLowerCase().includes(t)) &&
        (!fRol.value || r.rol === fRol.value) &&
        (!fAct.value || (fAct.value === 'si') === (r.activo === true)));
      tbody.replaceChildren(...vis.map((r) => el('tr', null,
        el('td', { 'data-label': 'Nombre' }, r.nombre || '—'),
        el('td', { 'data-label': 'Correo' }, r.email || '—'),
        el('td', { 'data-label': 'Rol' }, r.rol || '—'),
        el('td', { 'data-label': 'Estado' }, el('span', { class: 'badge ' + (r.activo === true ? 'ok' : 'off') }, r.activo === true ? 'Activo' : 'Inactivo')),
        el('td', { 'data-label': 'Alta' }, fecha(r.creado_en || r.created_at)))));
      if (!status.classList.contains('is-bad')) {
        status.textContent = rows.length === 0
          ? 'La consulta no devolvió filas. Si esperabas ver usuarios, las políticas RLS actuales pueden estar limitando la consulta.'
          : vis.length + ' de ' + rows.length + ' usuarios' + (rows.length >= C.MAX_USUARIOS ? ' (límite de ' + C.MAX_USUARIOS + ' filas alcanzado)' : '') + '.';
      }
    }

    async function cargar() {
      status.className = 'muted';
      status.textContent = 'Cargando usuarios…';
      const { data, error } = await client.from(C.TABLA_USUARIOS).select(C.COLUMNAS_USUARIOS)
        .order('email').limit(C.MAX_USUARIOS);
      if (error) {
        rows = [];
        status.className = 'notice is-bad';
        status.textContent = describirError(error);
      } else {
        rows = (data || []).filter((r) => !r.eliminado_at);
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
