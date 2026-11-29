/* admin/plan_trabajo.js — Vista del plan de trabajo. */
(function () {
  'use strict';
  async function render(box, ctx) {
    const { el } = ctx;
    box.replaceChildren(el('h2', null, 'Plan de trabajo'), el('p', { class: 'lead' }, 'Estado de las fases del proyecto.'));

    const fases = [
      { nombre: 'Fase 1', estado: 'Verificada', detalle: 'Panel de solo lectura, login, Storage, usuarios.' },
      { nombre: 'Fase 2 (migración SQL)', estado: 'Verificada', detalle: 'Roles, funciones, RLS, configuración global.' },
      { nombre: 'Fase 2.1 (CRUD)', estado: 'Verificada', detalle: 'Crear, editar nombre/correo, activar/desactivar, borrar, copiar correo.' },
      { nombre: 'Fase 2.1 (Carga masiva)', estado: 'Verificada', detalle: 'Integrada en Administradores nuevos y Admins Old.' },
      { nombre: 'Fase 2.2 (Editor visual)', estado: 'Pendiente', detalle: 'Requiere plan técnico detallado.' },
      { nombre: 'Fase 3 (Mejoras)', estado: 'Pendiente', detalle: 'Diseño, auditoría, backups.' }
    ];

    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, el('th', null, 'Fase'), el('th', null, 'Estado'), el('th', null, 'Detalle'))),
      el('tbody', null, ...fases.map(f => el('tr', null,
        el('td', null, f.nombre),
        el('td', null, el('span', { class: 'badge ' + (f.estado === 'Verificada' ? 'ok' : f.estado === 'En prueba' ? 'off' : '') }, f.estado)),
        el('td', null, f.detalle)
      )))
    );

    const pendientes = [
      'Verificar que la carga masiva funciona en Administradores nuevos y Admins Old (verificado).',
      'Editor visual de los 49 temas (Fase 2.2) — plan técnico pendiente.',
      'Pruebas de seguridad con cuentas de prueba.',
      'Documentación del proyecto.'
    ];

    box.append(
      el('div', { class: 'tablewrap', style: 'margin-bottom:1rem;' }, tabla),
      el('div', { class: 'card' }, el('h3', null, 'Pendientes'), el('ul', null, ...pendientes.map(p => el('li', null, p))))
    );
  }
  window.AdminPlanTrabajo = { render };
})();
