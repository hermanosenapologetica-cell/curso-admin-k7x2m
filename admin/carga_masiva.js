/* admin/carga_masiva.js — Carga masiva de correos con vista previa. */
(function () {
  'use strict';
  async function render(box, ctx) {
    const { client, el, own, describirError } = ctx;
    box.replaceChildren(el('h2', null, 'Carga masiva de correos'), el('p', { class: 'lead' }, 'Pega una lista de correos (uno por línea o separados por comas). Primero se muestra una vista previa antes de guardar.'));

    if (own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede usar esta función.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' });
    const textarea = el('textarea', { rows: 8, placeholder: 'correo1@ejemplo.com\ncorreo2@ejemplo.com\ncorreo3@ejemplo.com', style: 'width:100%; font:inherit; padding:.5rem;' });
    const rolSelect = el('select', null,
      el('option', { value: 'administrador' }, 'Administrador nuevo'),
      el('option', { value: 'admin_old' }, 'Admin Old'),
      el('option', { value: 'auxiliar' }, 'Auxiliar')
    );
    const btnPrev = el('button', { type: 'button', class: 'btn' }, 'Vista previa');
    const btnGuardar = el('button', { type: 'button', class: 'btn', style: 'display:none;' }, 'Confirmar y guardar');
    const resultados = el('div', { style: 'margin-top:1rem;' });

    let validosPendientes = [];

    btnPrev.addEventListener('click', async () => {
      status.className = 'muted'; status.textContent = 'Validando…';
      btnGuardar.style.display = 'none';
      resultados.replaceChildren();
      try {
        const res = await window.GestionUsuarios.previsualizarCargaMasiva(client, textarea.value, rolSelect.value);
        validosPendientes = res.validos;
        const parts = [];
        parts.push(el('p', null, 'Válidos: ' + res.validos.length));
        if (res.invalidos.length) parts.push(el('p', { style: 'color:#b3261e;' }, 'Inválidos: ' + res.invalidos.join(', ')));
        if (res.duplicados.length) parts.push(el('p', { style: 'color:#b3261e;' }, 'Duplicados: ' + res.duplicados.join(', ')));
        if (res.validos.length > 0) {
          parts.push(el('p', null, 'Correos válidos que se agregarán:'));
          const ul = el('ul');
          res.validos.forEach(v => ul.appendChild(el('li', null, v.email)));
          parts.push(ul);
          btnGuardar.style.display = 'inline-block';
        }
        resultados.append(...parts);
        status.textContent = 'Vista previa lista. Revisa y confirma.';
      } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
    });

    btnGuardar.addEventListener('click', async () => {
      status.className = 'muted'; status.textContent = 'Guardando…';
      try {
        const res = await window.GestionUsuarios.confirmarCargaMasiva(client, validosPendientes);
        if (res.error) { status.className = 'notice is-bad'; status.textContent = 'Error: ' + res.error; return; }
        status.textContent = 'Agregados: ' + res.agregados + '.';
        resultados.replaceChildren();
        validosPendientes = [];
        btnGuardar.style.display = 'none';
        textarea.value = '';
      } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
    });

    box.append(
      el('div', { class: 'card' }, el('h3', null, 'Lista de correos'), textarea),
      el('div', { class: 'toolbar' }, rolSelect, btnPrev, btnGuardar),
      status,
      resultados
    );
  }
  window.AdminCargaMasiva = { render };
})();
