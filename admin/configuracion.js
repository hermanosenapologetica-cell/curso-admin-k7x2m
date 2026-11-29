/* admin/configuracion.js — Vista de Configuración general. */
(function () {
  'use strict';
  async function render(box, ctx) {
    const { client, el, own, config: C, describirError } = ctx;
    box.replaceChildren(el('h2', null, 'Configuración'), el('p', { class: 'lead' }, 'Ajustes generales del panel. Solo el superadministrador puede acceder.'));

    if (own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede acceder a la configuración.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' });
    const checkAux = el('input', { type: 'checkbox' });

    async function cargar() {
      const activo = await window.GestionUsuarios.leerAuxiliaresGlobal(client);
      checkAux.checked = !!activo;
      status.textContent = 'Estado actual: ' + (activo ? 'Auxiliares habilitados' : 'Auxiliares deshabilitados') + '.';
    }

    checkAux.addEventListener('change', async () => {
      try {
        await window.GestionUsuarios.toggleAuxiliaresGlobal(client, checkAux.checked);
        status.textContent = 'Actualizado: ' + (checkAux.checked ? 'Auxiliares habilitados' : 'Auxiliares deshabilitados') + '.';
      } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); checkAux.checked = !checkAux.checked; }
    });

    const cardAux = el('section', { class: 'card' }, el('h3', null, 'Auxiliares'), el('label', null, checkAux, ' Habilitar módulo de auxiliares en todo el sistema'), status);
    const cardVersion = el('section', { class: 'card' }, el('h3', null, 'Versión'), el('p', null, 'Panel de administración Fase 2.'), el('p', { class: 'muted' }, 'Migración instalada: ' + (C.MIGRACION_INSTALADA ? 'Sí' : 'No')), el('p', { class: 'muted' }, 'Proyecto: ' + C.SUPABASE_URL));

    box.append(el('div', { class: 'cards' }, cardAux, cardVersion));
    await cargar();
  }
  window.AdminConfiguracion = { render };
})();
