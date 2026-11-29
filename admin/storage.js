/* admin/storage.js — Explorador del bucket. SOLO LECTURA.
 * Usa únicamente list() y createSignedUrl() (enlace temporal de 60 s, respeta RLS).
 * No sube, mueve, renombra ni borra archivos.
 */
(function () {
  'use strict';

  const fecha = (v) => {
    if (!v) return '—';
    const d = new Date(v);
    return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  };
  const tam = (n) => {
    if (typeof n !== 'number') return '—';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  };

  async function render(box, ctx) {
    const { client, el, own, config: C, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Materiales en Storage'),
      el('p', { class: 'lead' }, 'Explorador de solo lectura del bucket «' + C.STORAGE_BUCKET + '». No se puede subir, mover ni borrar nada.')
    );
    if (!own.autorizado || own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Tu cuenta no está autorizada en esta fase para consultar Storage.'));
      return;
    }

    const bucket = client.storage.from(C.STORAGE_BUCKET);
    let stack = [];
    let items = [];
    let offset = 0;
    let hayMas = false;

    const crumbs = el('nav', { class: 'crumbs', 'aria-label': 'Ruta actual' });
    const status = el('p', { class: 'muted', role: 'status' });
    const tbody = el('tbody');
    const mas = el('button', { type: 'button', class: 'btn btn-ghost' }, 'Cargar más');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Tipo', 'Tamaño', 'Modificado', 'Acción'].map((h) => el('th', { scope: 'col' }, h)))),
      tbody);
    box.append(crumbs, status, el('div', { class: 'tablewrap' }, tabla), el('div', { class: 'toolbar' }, mas));

    function pintaRuta() {
      const parts = [el('button', { type: 'button', class: 'link', onclick: () => ir([]) }, C.STORAGE_BUCKET)];
      stack.forEach((n, i) => {
        parts.push(el('span', { 'aria-hidden': 'true' }, '/'));
        parts.push(el('button', { type: 'button', class: 'link', onclick: () => ir(stack.slice(0, i + 1)) }, n));
      });
      crumbs.replaceChildren(...parts);
    }

    async function abrir(nombre) {
      const ruta = stack.concat(nombre).join('/');
      const w = window.open('about:blank', '_blank');
      const { data, error } = await bucket.createSignedUrl(ruta, 60);
      const base = C.SUPABASE_URL.trim().replace(/\/$/, '') + '/';
      if (error || !data || !String(data.signedUrl).startsWith(base)) {
        if (w) w.close();
        status.className = 'notice is-bad';
        status.textContent = error ? describirError(error) : 'No se obtuvo un enlace válido.';
        return;
      }
      if (w) { w.opener = null; w.location.href = data.signedUrl; }
      else { status.className = 'notice'; status.textContent = 'El navegador bloqueó la ventana emergente. Permítela e inténtalo de nuevo.'; }
    }

    function pintaFilas() {
      tbody.replaceChildren(...items.map((it) => {
        const carpeta = it.id === null || it.id === undefined;
        return el('tr', null,
          el('td', { 'data-label': 'Nombre' }, carpeta
            ? el('button', { type: 'button', class: 'link', onclick: () => ir(stack.concat(it.name)) }, it.name + '/')
            : it.name),
          el('td', { 'data-label': 'Tipo' }, carpeta ? 'Carpeta' : ((it.metadata && it.metadata.mimetype) || 'Archivo')),
          el('td', { 'data-label': 'Tamaño' }, carpeta ? '—' : tam(it.metadata && it.metadata.size)),
          el('td', { 'data-label': 'Modificado' }, fecha(it.updated_at || it.created_at)),
          el('td', { 'data-label': 'Acción' }, carpeta ? '' : el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => abrir(it.name) }, 'Abrir (60 s)')));
      }));
      mas.hidden = !hayMas;
    }

    async function cargar(reiniciar) {
      if (reiniciar) { offset = 0; items = []; }
      status.className = 'muted';
      status.textContent = 'Cargando…';
      const { data, error } = await bucket.list(stack.join('/'), {
        limit: C.STORAGE_PAGINA, offset, sortBy: { column: 'name', order: 'asc' }
      });
      if (error) {
        status.className = 'notice is-bad';
        status.textContent = describirError(error);
        hayMas = false;
        pintaFilas();
        return;
      }
      const nuevos = (data || []).filter((x) => x.name !== '.emptyFolderPlaceholder');
      hayMas = (data || []).length === C.STORAGE_PAGINA;
      offset += (data || []).length;
      items = items.concat(nuevos).sort((a, b) => (a.id === null) === (b.id === null) ? 0 : (a.id === null ? -1 : 1));
      pintaFilas();
      status.textContent = items.length === 0
        ? 'No hay elementos visibles aquí. La carpeta puede estar vacía o las políticas actuales pueden no permitir verla (Storage no devuelve error en ese caso).'
        : items.length + ' elemento(s) visibles.';
    }

    function ir(nuevaPila) { stack = nuevaPila; pintaRuta(); cargar(true); }
    mas.addEventListener('click', () => cargar(false));
    pintaRuta();
    await cargar(true);
  }

  window.AdminStorage = { render };
})();
