/* admin/storage.js — Administrador de materiales en Storage.
 * Lectura, subida, reemplazo, copia de referencia y papelera (_papelera/).
 * Operaciones de escritura reservadas EXCLUSIVAMENTE al superadministrador (y RLS).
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
  const codigoMedia = (nombre) => {
    const n = String(nombre || '').toLowerCase();
    if (n.endsWith('.webp')) return 's:' + nombre;
    if (/\.(jpe?g|png|gif)$/.test(n)) return 'i:' + nombre;
    if (/\.(m4a|mp3|opus|ogg|wav)$/.test(n)) return 'a:' + nombre.replace(/\.(m4a|mp3|opus|ogg|wav)$/i, '');
    if (/\.(mp4|webm|mov)$/.test(n)) return 'v:' + nombre.replace(/\.(mp4|webm|mov)$/i, '');
    return 'd:' + nombre + '|' + nombre;
  };

  // Lista blanca segura: sin html/htm/js/svg ni ejecutables.
  const TIPOS_PERMITIDOS = {
    jpg: ['image/jpeg'], jpeg: ['image/jpeg'], png: ['image/png'],
    gif: ['image/gif'], webp: ['image/webp'],
    mp3: ['audio/mpeg'], m4a: ['audio/mp4', 'audio/x-m4a'],
    opus: ['audio/opus', 'audio/ogg'], ogg: ['audio/ogg'],
    wav: ['audio/wav', 'audio/x-wav', 'audio/wave'],
    mp4: ['video/mp4'], webm: ['video/webm'], mov: ['video/quicktime'],
    pdf: ['application/pdf'], txt: ['text/plain'],
    doc: ['application/msword'],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    xls: ['application/vnd.ms-excel'],
    xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ppt: ['application/vnd.ms-powerpoint'],
    pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation']
  };
  const ACCEPT = Object.keys(TIPOS_PERMITIDOS).map((e) => '.' + e).join(',');
  const TAMANO_MAX = 50 * 1024 * 1024; // 50 MB por archivo
  const extensionDe = (nombre) => {
    const m = /\.([a-z0-9]+)$/i.exec(String(nombre || '').trim());
    return m ? m[1].toLowerCase() : '';
  };
  // Devuelve mensaje de rechazo o null si el archivo es aceptable.
  function validarArchivo(file) {
    if (!file) return 'No se seleccionó ningún archivo.';
    const ext = extensionDe(file.name);
    if (!TIPOS_PERMITIDOS[ext]) return 'Tipo de archivo no permitido: «' + file.name + '».';
    if (!file.size) return 'El archivo «' + file.name + '» está vacío.';
    if (file.size > TAMANO_MAX) return 'El archivo «' + file.name + '» supera el máximo de 50 MB.';
    const mime = String(file.type || '').split(';')[0].trim().toLowerCase();
    if (mime && !TIPOS_PERMITIDOS[ext].includes(mime)) {
      return 'El contenido de «' + file.name + '» (' + mime + ') no coincide con su extensión.';
    }
    return null;
  }

  async function render(box, ctx) {
    const { client, el, own, config: C, describirError } = ctx;
    box.replaceChildren(
      el('h2', null, 'Materiales en Storage'),
      el('p', { class: 'lead' }, 'Administra imágenes, audios, videos y documentos del bucket privado «' + C.STORAGE_BUCKET + '».')
    );
    if (!own.autorizado || own.rol !== 'superadmin') {
      box.append(el('div', { class: 'notice' }, 'Solo el superadministrador puede administrar el almacenamiento privado.'));
      return;
    }

    const bucket = client.storage.from(C.STORAGE_BUCKET);
    let stack = [];
    let items = [];
    let offset = 0;
    let hayMas = false;

    const crumbs = el('nav', { class: 'crumbs', 'aria-label': 'Ruta actual' });
    const status = el('p', { class: 'muted', role: 'status' });
    const filtro = el('input', { type: 'search', placeholder: 'Filtrar archivos visibles por nombre…', 'aria-label': 'Buscar archivo' });
    const tbody = el('tbody');
    const mas = el('button', { type: 'button', class: 'btn btn-ghost' }, 'Cargar más');
    const tabla = el('table', { class: 'tabla' },
      el('thead', null, el('tr', null, ...['Nombre', 'Tipo', 'Tamaño', 'Modificado', 'Acciones'].map((h) => el('th', { scope: 'col' }, h)))),
      tbody);

    const inSubir = el('input', { type: 'file', multiple: '', accept: ACCEPT });
    inSubir.addEventListener('change', async () => {
      const files = Array.from(inSubir.files || []);
      inSubir.value = '';
      if (!files.length) return;
      const prefijo = stack.length ? stack.join('/') + '/' : '';
      let subidos = 0;
      const omitidos = [];
      for (const file of files) {
        const rechazo = validarArchivo(file);
        if (rechazo) { omitidos.push(rechazo); continue; }
        const nombreLimpio = file.name.replace(/[^\w.\-]+/g, '_');
        status.className = 'muted';
        status.textContent = 'Subiendo ' + nombreLimpio + '…';
        const { error } = await bucket.upload(prefijo + nombreLimpio, file, { upsert: false, contentType: file.type || undefined });
        if (error) {
          if (/already exists|duplicate|resource already/i.test(error.message || '')) {
            if (confirm('El archivo «' + nombreLimpio + '» ya existe. ¿Deseas reemplazarlo?')) {
              const { error: e2 } = await bucket.upload(prefijo + nombreLimpio, file, { upsert: true, contentType: file.type || undefined });
              if (e2) { omitidos.push(nombreLimpio + ': ' + describirError(e2)); continue; }
              subidos += 1;
            } else {
              omitidos.push(nombreLimpio + ': reemplazo cancelado, no se subió.');
            }
          } else {
            omitidos.push(nombreLimpio + ': ' + describirError(error));
          }
        } else {
          subidos += 1;
        }
      }
      if (subidos > 0) await cargar(true);
      status.className = omitidos.length ? 'notice is-bad' : 'muted';
      status.textContent = (subidos > 0 && !omitidos.length)
        ? 'Subida completada (' + subidos + ' archivo(s)).'
        : 'Subidos: ' + subidos + '.' + (omitidos.length ? ' Omitidos: ' + omitidos.join(' · ') : '');
    });

    const uploadCard = el('div', { class: 'card', style: 'margin-bottom:1rem;' },
      el('h3', null, 'Subir nuevos materiales'),
      el('p', { class: 'muted' }, 'Se guardarán en la carpeta actual (para volver a la raíz, haz clic en «assets» arriba de la tabla).'),
      el('label', { class: 'upload' }, 'Seleccionar imagen, audio, video o documento', inSubir)
    );

    box.append(uploadCard, crumbs, el('div', { class: 'toolbar' }, filtro, el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => cargar(true) }, 'Actualizar')), status, el('div', { class: 'tablewrap' }, tabla), el('div', { class: 'toolbar' }, mas));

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
      else { status.className = 'notice'; status.textContent = 'El navegador bloqueó la ventana emergente.'; }
    }

    function reemplazar(nombre) {
      const inp = el('input', { type: 'file', accept: ACCEPT });
      inp.onchange = async () => {
        const file = inp.files && inp.files[0];
        if (!file) return;
        const rechazo = validarArchivo(file);
        if (rechazo) { status.className = 'notice is-bad'; status.textContent = rechazo; return; }
        const extNueva = extensionDe(file.name);
        const extActual = extensionDe(nombre);
        const equivalentes = (a, b) => a === b || (['jpg', 'jpeg'].includes(a) && ['jpg', 'jpeg'].includes(b));
        if (!equivalentes(extNueva, extActual)) {
          status.className = 'notice is-bad';
          status.textContent = 'El reemplazo debe tener la misma extensión que «' + nombre + '».';
          return;
        }
        const ruta = stack.concat(nombre).join('/');
        if (!confirm('¿Reemplazar «' + ruta + '» por «' + file.name + '»? Se conservará el nombre en el curso.')) {
          status.className = 'muted';
          status.textContent = 'Reemplazo cancelado. No se subió ningún archivo.';
          return;
        }
        status.className = 'muted';
        status.textContent = 'Reemplazando ' + ruta + '…';
        const { error } = await bucket.upload(ruta, file, { upsert: true, contentType: file.type || undefined });
        if (error) { status.className = 'notice is-bad'; status.textContent = describirError(error); return; }
        status.textContent = 'Archivo reemplazado correctamente.';
        await cargar(true);
      };
      inp.click();
    }

    async function moverAPapelera(nombre) {
      const ruta = stack.concat(nombre).join('/');
      if (!confirm('¿Mover «' + ruta + '» a la papelera (_papelera/)? Podrás restaurarlo desde esa carpeta.')) return;
      const destino = '_papelera/' + Date.now() + '__' + encodeURIComponent(ruta);
      const { error } = await bucket.move(ruta, destino);
      if (error) { status.className = 'notice is-bad'; status.textContent = describirError(error); return; }
      status.textContent = 'Movido a ' + destino;
      await cargar(true);
    }

    async function restaurarDePapelera(nombre) {
      const rutaActual = stack.concat(nombre).join('/');
      const m = /^\d+__(.+)$/.exec(nombre);
      let original = null;
      if (m) { try { original = decodeURIComponent(m[1]); } catch (_) { original = null; } }
      if (!original) original = nombre.replace(/^\d+_/, ''); // papelera antigua: solo nombre, raíz
      if (!confirm('¿Restaurar «' + original + '» a su ruta original?')) return;
      const { error } = await bucket.move(rutaActual, original);
      if (error) { status.className = 'notice is-bad'; status.textContent = describirError(error); return; }
      status.textContent = 'Restaurado como ' + original;
      await cargar(true);
    }

    async function borrarDefinitivo(nombre) {
      const ruta = stack.concat(nombre).join('/');
      if (!confirm('ADVERTENCIA: ¿Eliminar DEFINITIVAMENTE «' + ruta + '» de Supabase? Esta acción NO se puede deshacer.')) return;
      const { error } = await bucket.remove([ruta]);
      if (error) { status.className = 'notice is-bad'; status.textContent = describirError(error); return; }
      status.textContent = 'Eliminado definitivamente.';
      await cargar(true);
    }

    function pintaFilas() {
      const q = filtro.value.trim().toLowerCase();
      const enPapelera = stack[0] === '_papelera';
      const visibles = items.filter((it) => !q || String(it.name || '').toLowerCase().includes(q));
      tbody.replaceChildren(...visibles.map((it) => {
        const carpeta = it.id === null || it.id === undefined;
        const acciones = el('td', { 'data-label': 'Acciones' });
        if (!carpeta) {
          acciones.append(
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => abrir(it.name) }, 'Abrir'),
            ' ',
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
              const cod = codigoMedia(it.name);
              await window.GestionUsuarios.copiarAlPortapapeles(cod);
              status.textContent = 'Código copiado para editor: ' + cod;
            } }, 'Copiar código'),
            ' ',
            enPapelera
              ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => restaurarDePapelera(it.name) }, 'Restaurar')
              : el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => reemplazar(it.name) }, 'Reemplazar'),
            ' ',
            enPapelera
              ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'color:#b3261e;', onclick: () => borrarDefinitivo(it.name) }, 'Borrar')
              : el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'color:#b3261e;', onclick: () => moverAPapelera(it.name) }, 'Papelera')
          );
        }
        return el('tr', null,
          el('td', { 'data-label': 'Nombre' }, carpeta
            ? el('button', { type: 'button', class: 'link', onclick: () => ir(stack.concat(it.name)) }, it.name + '/')
            : it.name),
          el('td', { 'data-label': 'Tipo' }, carpeta ? 'Carpeta' : ((it.metadata && it.metadata.mimetype) || 'Archivo')),
          el('td', { 'data-label': 'Tamaño' }, carpeta ? '—' : tam(it.metadata && it.metadata.size)),
          el('td', { 'data-label': 'Modificado' }, fecha(it.updated_at || it.created_at)),
          acciones);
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
        ? 'Carpeta vacía.'
        : items.length + ' elemento(s) cargados.';
    }

    function ir(nuevaPila) { stack = nuevaPila; pintaRuta(); cargar(true); }
    filtro.addEventListener('input', pintaFilas);
    mas.addEventListener('click', () => cargar(false));
    pintaRuta();
    await cargar(true);
  }

  window.AdminStorage = { render };
})();
