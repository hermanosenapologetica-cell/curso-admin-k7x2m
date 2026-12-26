/* admin/administradores.js — Vista de Administradores nuevos. */
(function () {
  'use strict';
  const fecha = (v) => { const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }); };

  async function render(box, ctx) {
    const { client, el, own, describirError } = ctx;
    box.replaceChildren(el('h2', null, 'Administradores nuevos'), el('p', { class: 'lead' }, 'Lista entregada por Rodo de Meta. Deben haber adjuntado imagen de evidencia como apologistas. Solo el superadministrador puede gestionar esta lista.'));

    if (own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede gestionar administradores.'));
      return;
    }

    const status = el('p', { class: 'muted', role: 'status' });
    const tbody = el('tbody');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Correo', 'Estado', 'Alta', 'Acciones'].map(h => el('th', { scope: 'col' }, h)))),
      tbody);

    const nombre = el('input', { type: 'text', placeholder: 'Nombre', required: true });
    const email = el('input', { type: 'email', placeholder: 'Correo (Google)', required: true });
    const notaEvidencia = el('input', { type: 'text', placeholder: 'Referencia de evidencia / certificado (opcional)' });
    const chkEvidencia = el('input', { type: 'checkbox', required: true });
    const btnGuardar = el('button', { type: 'submit', class: 'btn' }, 'Guardar');
    const form = el('form', { class: 'card', style: 'margin-bottom:1rem' },
      el('h3', null, 'Añadir administrador nuevo'),
      el('div', { class: 'toolbar' }, nombre, email, notaEvidencia),
      el('label', { style: 'display:block;margin-bottom:.75rem;font-size:.92rem;' },
        chkEvidencia, ' Confirmo que adjuntó imagen como evidencia de que es apologista (lista de Rodo)'),
      btnGuardar
    );

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btnGuardar.disabled) return;
      btnGuardar.disabled = true;
      if (!chkEvidencia.checked) {
        status.className = 'notice is-bad';
        status.textContent = 'No se puede incluir como Admin New sin confirmar la imagen de evidencia como apologista.';
        btnGuardar.disabled = false;
        return;
      }
      status.className = 'muted'; status.textContent = 'Guardando…';
      try {
        await window.GestionUsuarios.crearUsuario(client, {
          email: email.value,
          nombre: nombre.value,
          rol: 'administrador',
          apartado: 'admin_nuevo',
          certificado_apologista: true,
          certificado_leyenda: notaEvidencia.value.trim() || 'Apologista (evidencia verificada)',
          origen_registro: 'rodo_meta',
          notas: notaEvidencia.value.trim()
        });
        status.textContent = 'Administrador nuevo creado.';
        form.reset();
        await cargar();
      } catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); } finally { btnGuardar.disabled = false; }
    });

    // --- Bloque de carga masiva ---
    const masivaBox = el('div', { class: 'card', style: 'display:none; margin-bottom:1rem;' });
    const textarea = el('textarea', { rows: 6, placeholder: 'correo1@ejemplo.com\nNombre Apellido, correo2@ejemplo.com', style: 'width:100%; font:inherit; padding:.5rem;' });
    const chkEvidenciaMasiva = el('input', { type: 'checkbox' });
    const btnPrev = el('button', { type: 'button', class: 'btn btn-ghost' }, 'Vista previa');
    const btnConfirm = el('button', { type: 'button', class: 'btn', style: 'display:none;' }, 'Confirmar y guardar');
    const masivaStatus = el('p', { class: 'muted', role: 'status' });
    const masivaLista = el('div', { style: 'margin-top:.5rem;' });
    let validosPendientes = [];

    masivaBox.append(
      el('h3', null, 'Carga masiva de Admins New (lista de Rodo)'),
      textarea,
      el('label', { style: 'display:block;margin:.6rem 0;font-size:.92rem;' },
        chkEvidenciaMasiva, ' Confirmo que todos los correos de esta lista adjuntaron imagen de evidencia como apologistas'),
      el('div', { class: 'toolbar' }, btnPrev, btnConfirm),
      masivaStatus,
      masivaLista
    );

    const btnMostrarMasiva = el('button', { type: 'button', class: 'btn btn-ghost', style: 'margin-bottom:1rem;' }, 'Carga masiva');
    btnMostrarMasiva.addEventListener('click', () => { masivaBox.style.display = masivaBox.style.display === 'none' ? 'block' : 'none'; });

    textarea.addEventListener('input', () => {
      chkEvidenciaMasiva.checked = false;
      validosPendientes = [];
      btnConfirm.style.display = 'none';
      btnConfirm.disabled = true;
      masivaLista.replaceChildren();
      masivaStatus.className = 'muted';
      masivaStatus.textContent = 'Texto modificado. Vuelve a validar.';
    });

    btnPrev.addEventListener('click', async () => {
      btnPrev.disabled = true;
      btnConfirm.disabled = true;
      btnConfirm.style.display = 'none';
      masivaLista.replaceChildren();
      masivaStatus.className = 'muted';
      masivaStatus.textContent = 'Validando…';
      try {
        const res = await window.GestionUsuarios.previsualizarCargaMasiva(client, textarea.value, 'administrador', {
          apartado: 'admin_nuevo',
          certificado_apologista: true,
          certificado_leyenda: 'Apologista (evidencia verificada)',
          origen_registro: 'rodo_meta'
        });
        validosPendientes = res.validos;
        const parts = [el('p', null, 'Válidos: ' + res.validos.length)];
        if (res.invalidos.length) parts.push(el('p', { style: 'color:#b3261e;' }, 'Inválidos: ' + res.invalidos.join(', ')));
        if (res.duplicados.length) parts.push(el('p', { style: 'color:#b3261e;' }, 'Duplicados: ' + res.duplicados.join(', ')));
        if (res.validos.length > 0) {
          const ul = el('ul'); res.validos.forEach(v => ul.appendChild(el('li', null, v.email)));
          parts.push(el('p', null, 'Se agregarán:'), ul);
          btnConfirm.disabled = false;
          btnConfirm.style.display = 'inline-block';
        }
        masivaLista.append(...parts);
        masivaStatus.textContent = 'Revisa y confirma.';
      } catch (err) {
        validosPendientes = [];
        masivaStatus.className = 'notice is-bad';
        masivaStatus.textContent = describirError(err);
        btnConfirm.disabled = true;
        btnConfirm.style.display = 'none';
      } finally {
        btnPrev.disabled = false;
      }
    });

    btnConfirm.addEventListener('click', async () => {
      if (!chkEvidenciaMasiva.checked) {
        masivaStatus.className = 'notice is-bad';
        masivaStatus.textContent = 'Debes confirmar que los solicitantes de esta lista presentaron imagen de evidencia como apologistas.';
        return;
      }
      if (validosPendientes.length === 0) { masivaStatus.textContent = 'No hay correos válidos para guardar.'; return; }
      btnPrev.disabled = true;
      btnConfirm.disabled = true;
      masivaStatus.className = 'muted';
      masivaStatus.textContent = 'Guardando…';
      try {
        const res = await window.GestionUsuarios.confirmarCargaMasiva(client, validosPendientes);
        if (res.error) {
          masivaStatus.className = 'notice is-bad';
          masivaStatus.textContent = 'Error: ' + res.error;
          btnPrev.disabled = false;
          btnConfirm.disabled = false;
          return;
        }
        const fallos = res.errores || [];
        masivaStatus.className = fallos.length ? 'notice is-bad' : 'muted';
        masivaStatus.textContent = 'Agregados: ' + res.agregados + '.'
          + (fallos.length ? ' No se agregaron: ' + fallos.map((f) => f.email + ' (' + f.error + ')').join(', ') + '.' : '');
        validosPendientes = [];
        btnConfirm.style.display = 'none';
        masivaLista.replaceChildren();
        textarea.value = '';
        await cargar();
      } catch (err) {
        masivaStatus.className = 'notice is-bad';
        masivaStatus.textContent = describirError(err);
      } finally {
        btnPrev.disabled = false;
        btnConfirm.disabled = false;
      }
    });

    async function cargar() {
      status.className = 'muted'; status.textContent = 'Cargando…';
      let data, error;
      try { data = await window.GestionUsuarios.listarPorRoles(client, ['admin', 'administrador', 'admin_nuevo']); }
      catch (e) { error = e; }
      if (error) { status.className = 'notice is-bad'; status.textContent = describirError(error); return; }
      tbody.replaceChildren(...(data || []).map(r => el('tr', null,
        el('td', { 'data-label': 'Nombre' }, r.nombre || '—'),
        el('td', { 'data-label': 'Correo' }, r.email),
        el('td', { 'data-label': 'Estado' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
          try { await window.GestionUsuarios.toggleActivo(client, r.id || r.email, !r.activo); await cargar(); }
          catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
        } }, r.activo ? 'Activo' : 'Inactivo')),
        el('td', { 'data-label': 'Alta' }, fecha(r.creado_en || r.created_at)),
        el('td', { 'data-label': 'Acciones' },
          el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            const nuevo = prompt('Nuevo nombre para ' + r.email, r.nombre || '');
            if (nuevo && nuevo.trim()) {
              try { await window.GestionUsuarios.actualizarUsuario(client, r.id || r.email, { nombre: nuevo.trim() }); await cargar(); }
              catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
            }
          } }, 'Nombre'),
          ' ',
          el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            const nuevo = prompt('Nuevo correo para ' + r.email + '\n\nADVERTENCIA: Debe coincidir con la cuenta de Google que usará esta persona. Si cambias el correo, perderá acceso con su cuenta anterior.', r.email);
            if (nuevo && nuevo.trim() && nuevo.trim() !== r.email) {
              try { await window.GestionUsuarios.actualizarUsuario(client, r.id || r.email, { email: nuevo.trim() }); await cargar(); }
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
            if (confirm('¿Enviar a papelera a ' + r.email + '? Podrás reactivarlo desde Usuarios si hace falta.')) {
              try { await window.GestionUsuarios.eliminarUsuario(client, r.id || r.email); await cargar(); }
              catch (err) { status.className = 'notice is-bad'; status.textContent = describirError(err); }
            }
          } }, 'Borrar')
        )
      )));
      status.textContent = (data || []).length + ' administrador(es) nuevos.';
    }

    box.append(form, btnMostrarMasiva, masivaBox, status, el('div', { class: 'tablewrap' }, tabla));
    await cargar();
  }
  window.AdminAdministradores = { render };
})();
