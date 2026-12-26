/* admin/plan_trabajo.js — Vista del estado actual del proyecto. */
(function () {
  'use strict';
  async function render(box, ctx) {
    const { el } = ctx;
    box.replaceChildren(el('h2', null, 'Plan de trabajo'), el('p', { class: 'lead' }, 'Estado del proyecto pendiente de verificación en Supabase con la cuenta hermanosenapologetica@gmail.com. Nada de esto afirma migración instalada ni fases probadas en producción.'));

    const fases = [
      { nombre: 'Fase 1 · Acceso y seguridad base', estado: 'Pendiente de verificación', detalle: 'Login Google, bloqueo visual, URLs firmadas 300 s con renovación automática cada 210 s.' },
      { nombre: 'Fase 2 · Tablas, roles y RLS', estado: 'Pendiente de verificación', detalle: 'SQL no destructivo, triggers anti-duplicados, protección del superadmin y auditoría.' },
      { nombre: 'Fase 2.1 · CRUD y carga masiva', estado: 'Pendiente de verificación', detalle: 'Usuarios, Administradores nuevos, Admins Old, Auxiliares (con interruptor) y Directivos.' },
      { nombre: 'Fase 2.2 · Editor visual WYSIWYG', estado: 'Pendiente de verificación', detalle: 'Edición directa en la página del curso (index.html?editar=1) y panel de los 49 temas, INICIO, FIN, NOGIF y Tema 26.' },
      { nombre: 'Fase 3 · Historial, Storage y Sanitización', estado: 'Pendiente de verificación', detalle: 'Historial con restauración, papelera recuperable, gestión de archivos en Storage y sanitización anti-XSS.' }
    ];

    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, el('th', null, 'Fase'), el('th', null, 'Estado'), el('th', null, 'Detalle'))),
      el('tbody', null, ...fases.map(f => el('tr', null,
        el('td', null, f.nombre),
        el('td', null, el('span', { class: 'badge' }, f.estado)),
        el('td', null, f.detalle)
      )))
    );

    const pasos = [
      'Diagnóstico de solo lectura en Supabase con hermanosenapologetica@gmail.com: confirmar tablas, columnas, RLS, triggers, bucket y conteo de 49 temas antes de cualquier SQL o migración. No ejecutar SQL sin autorización expresa de Edgar.',
      'Prueba iniciar sesión en index.html con tu cuenta superadmin y pulsar «✏️ Editar curso» abajo a la derecha.',
      'Prueba iniciar sesión con una cuenta de administrador para comprobar que solo ve contenido visible y no tiene acceso al editor.'
    ];

    box.append(
      el('div', { class: 'tablewrap', style: 'margin-bottom:1rem;' }, tabla),
      el('div', { class: 'card' }, el('h3', null, 'Verificación final'), el('ul', null, ...pasos.map(p => el('li', null, p))))
    );
  }
  window.AdminPlanTrabajo = { render };
})();
