/* admin/app.js — Arranque, navegación y pantallas. Fase 2. */
(function () {
  'use strict';
  const C = window.ADMIN_CONFIG;
  const A = window.AdminAuth;
  const root = document.getElementById('app');
  const state = { client: null, session: null, own: null, uid: null, pasada: 0 };

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return n;
  }
  const dl = (pares) => el('dl', { class: 'dl' }, pares.flatMap(([k, v]) => [el('dt', null, k), el('dd', null, v)]));
  const fecha = (v) => { const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }); };

  /* ---------- Pantallas de acceso ---------- */
  function puerta(...contenido) { root.replaceChildren(el('div', { class: 'gate' }, el('main', { id: 'main', class: 'card' }, ...contenido))); }

  function pantallaConfig(problemas) {
    puerta(el('h1', null, 'Falta configurar la conexión'),
      el('p', null, 'Abre admin/config.js y completa estos puntos. Solo se usan valores públicos.'),
      el('ul', null, problemas.map((p) => el('li', null, p))));
  }
  function pantallaLogin() {
    const msg = el('p', { class: 'muted', role: 'status' });
    puerta(el('h1', null, 'Panel de administración'),
      el('p', null, 'Inicia sesión con la misma cuenta de Google que usas en el curso. Si ya iniciaste sesión en el curso desde este mismo sitio, el panel usará esa sesión.'),
      el('button', { type: 'button', class: 'btn', onclick: async () => {
        msg.textContent = 'Redirigiendo a Google…';
        const { error } = await A.signIn();
        if (error) msg.textContent = A.describirError(error);
      } }, 'Iniciar sesión con Google'), msg);
  }
  function pantallaCargando(t) { puerta(el('p', { class: 'muted', role: 'status' }, t)); }
  function pantallaDenegada(motivo, correo) {
    puerta(el('h1', null, 'Acceso no disponible'),
      el('p', null, motivo),
      correo ? el('p', { class: 'muted' }, 'Sesión: ' + correo) : null,
      el('p', { class: 'muted' }, 'Esta verificación es informativa; el acceso real lo deciden las políticas de seguridad en Supabase.'),
      el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => A.signOut() }, 'Cerrar sesión'));
  }

  /* ---------- Panel ---------- */
  const VISTAS = { resumen: 'Resumen', usuarios: 'Usuarios', storage: 'Storage', administradores: 'Administradores nuevos', admins_old: 'Admins Old', auxiliares: 'Auxiliares', configuracion: 'Configuración' };

  function vistaResumen(box) {
    const u = state.session.user;
    const f = state.own.fila;
    let host = '—';
    try { host = new URL(C.SUPABASE_URL.trim()).host; } catch (_) { /* ignorar */ }
    box.replaceChildren(
      el('h2', null, 'Resumen'),
      el('p', { class: 'lead' }, 'Estado de tu sesión, tu autorización y el alcance de esta primera fase.'),
      el('div', { class: 'cards' },
        el('section', { class: 'card' }, el('h3', null, 'Sesión'), dl([
          ['Correo', u.email || '—'],
          ['Proveedor', (u.app_metadata && u.app_metadata.provider) || '—'],
          ['La sesión vence', state.session.expires_at ? fecha(state.session.expires_at * 1000) : '—']])),
        el('section', { class: 'card' }, el('h3', null, 'Tu autorización'), dl([
          ['Nombre', f.nombre || '—'], ['Rol', f.rol || '—'], ['Activo', f.activo === true ? 'Sí' : 'No'],
          ['Alta', f.creado_en ? fecha(f.creado_en) : '—']])),
        el('section', { class: 'card' }, el('h3', null, 'Conexión'), dl([['Proyecto', host], ['Bucket', C.STORAGE_BUCKET], ['Modo', 'Solo lectura']])),
        el('section', { class: 'card' }, el('h3', null, 'Migración'),
          el('p', null, C.MIGRACION_INSTALADA ? 'Marcada como instalada en config.js.' : 'Todavía no está instalada. El panel usa solo las 6 columnas originales de usuarios_autorizados.'),
          el('p', { class: 'muted' }, 'Según la verificación del 28 de noviembre de 2026, existe una política antigua de lectura abierta a cualquier cuenta autenticada; se corrige con la migración, no desde este panel.')),
        el('section', { class: 'card' }, el('h3', null, 'Alcance de la Fase 2'), el('ul', null,
          el('li', null, 'Consulta y edición de usuarios autorizados.'),
          el('li', null, 'Solo el superadministrador puede crear o modificar permisos.'),
          el('li', null, 'Los Auxiliares solo se habilitan con el interruptor global.'))));
  }

  const RENDER = {
    resumen: (box) => vistaResumen(box),
    usuarios: (box, ctx) => window.AdminUsuarios.render(box, ctx),
    storage: (box, ctx) => window.AdminStorage.render(box, ctx),
    administradores: (box, ctx) => window.AdminAdministradores.render(box, ctx),
    admins_old: (box, ctx) => window.AdminAdminsOld.render(box, ctx),
    auxiliares: (box, ctx) => window.AdminAuxiliares.render(box, ctx),
    configuracion: (box, ctx) => window.AdminConfiguracion.render(box, ctx)
  };

  function ir() {
    const v = (location.hash || '#resumen').slice(1);
    const vista = Object.prototype.hasOwnProperty.call(VISTAS, v) ? v : 'resumen';
    const box = document.getElementById('main');
    if (!box || !state.own) return;
    document.querySelectorAll('a.item').forEach((a) => {
      if (a.getAttribute('href') === '#' + vista) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = VISTAS[vista] + ' · Panel de administración';
    const mia = ++state.pasada;
    box.replaceChildren(el('p', { class: 'muted', role: 'status' }, 'Cargando…'));
    const ctx = { client: state.client, el, own: state.own, config: C, describirError: A.describirError };
    Promise.resolve(RENDER[vista](box, ctx)).catch((e) => {
      if (mia !== state.pasada) return;
      box.replaceChildren(el('div', { class: 'notice is-bad' }, A.describirError(e)));
    });
    cerrarMenu();
  }

  let side, scrim, menuBtn;
  function abrirMenu() { side.classList.add('is-open'); scrim.classList.add('is-open'); menuBtn.setAttribute('aria-expanded', 'true'); }
  function cerrarMenu() { if (!side) return; side.classList.remove('is-open'); scrim.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); }

  function pantallaPanel() {
    const f = state.own.fila;
    menuBtn = el('button', { type: 'button', class: 'btn btn-ghost menu', 'aria-expanded': 'false', 'aria-controls': 'lateral', onclick: abrirMenu }, 'Menú');
    scrim = el('div', { class: 'scrim', onclick: cerrarMenu });
    side = el('aside', { class: 'side', id: 'lateral', 'aria-label': 'Módulos' },
      el('div', { class: 'brand' }, el('h1', null, 'Curso de Apologética Católica'), el('p', null, 'Panel de administración')),
      el('p', { class: 'grp' }, 'Disponible ahora'),
      el('ul', null, Object.entries(VISTAS).map(([k, t]) => el('li', null, el('a', { class: 'item', href: '#' + k }, t)))));
    
    // Solo mostrar Configuración si es superadmin
    if (f.rol !== 'superadmin') {
      const configLink = side.querySelector('a[href="#configuracion"]');
      if (configLink) configLink.parentElement.remove();
    }

    root.replaceChildren(el('div', { class: 'layout' }, side, scrim,
      el('div', { class: 'main' },
        el('header', { class: 'top' }, menuBtn,
          el('div', { class: 'who' }, el('strong', null, f.nombre || f.email), el('span', null, f.email + ' · ' + f.rol)),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Cierra la sesión en este navegador, también en el curso si comparte sitio.', onclick: () => A.signOut() }, 'Cerrar sesión')),
        el('div', { class: 'ribbon', role: 'note' },
          el('strong', null, C.MIGRACION_INSTALADA ? 'Migración instalada. ' : 'Migración no instalada. '),
          C.MIGRACION_INSTALADA ? 'Fase 2 activa.' : 'Modo de solo lectura: este panel no guarda, crea ni elimina nada.'),
        el('main', { id: 'main', tabindex: '-1' }))));
    ir();
  }

  /* ---------- Arranque ---------- */
  async function entrar(session) {
    state.session = session;
    state.uid = session.user.id;
    pantallaCargando('Verificando tu autorización…');
    const { fila, error } = await A.cargarMiFila(session.user.email);
    if (error) return pantallaDenegada(A.describirError(error), session.user.email);
    const ev = A.evaluar(fila);
    state.own = { fila, rol: fila && fila.rol, autorizado: ev.ok };
    if (!ev.ok) return pantallaDenegada(ev.motivo, session.user.email);
    pantallaPanel();
  }

  async function iniciar() {
    const problemas = A.configIssues();
    if (problemas.length) return pantallaConfig(problemas);
    try { state.client = A.init(); } catch (e) { return pantallaConfig([e.message]); }
    const { data, error } = await A.getSession();
    if (error || !data.session) pantallaLogin(); else await entrar(data.session);
    A.onChange((evento, session) => {
      if (evento === 'SIGNED_OUT') { state.uid = null; state.own = null; pantallaLogin(); }
      else if (evento === 'SIGNED_IN' && session && session.user.id !== state.uid) setTimeout(() => entrar(session), 0);
    });
  }

  window.addEventListener('hashchange', ir);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarMenu(); });
  iniciar().catch((e) => pantallaConfig([A.describirError(e)]));
})();
