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
    const errorOAuth = typeof A.errorOAuthDesdeUrl === 'function' ? A.errorOAuthDesdeUrl() : null;
    if (errorOAuth) { msg.className = 'notice is-bad'; msg.textContent = 'El inicio de sesión devolvió un error: ' + errorOAuth; }
    puerta(el('h1', null, 'Panel de administración'),
      el('p', null, 'Inicia sesión con la misma cuenta de Google que usas en el curso.'),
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
      el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => A.signOut() }, 'Cerrar sesión'));
  }

  /* ---------- Panel ---------- */
  const VISTAS = { resumen: 'Resumen', usuarios: 'Usuarios', editor_temas: 'Editor de temas', storage: 'Storage', historial: 'Historial y Papelera', administradores: 'Administradores nuevos', admins_old: 'Admins Old', auxiliares: 'Auxiliares', directivos: 'Directivos', configuracion: 'Configuración', plan_trabajo: 'Plan de trabajo' };

  const SUPER = 'hermanosenapologetica@gmail.com';
  function esSuperAdmin(f) {
    return !!f && String(f.rol || '').trim().toLowerCase() === 'superadmin'
      && String(f.email || (state.session && state.session.user && state.session.user.email) || '').trim().toLowerCase() === SUPER;
  }

  function vistaResumen(box) {
    const u = state.session.user;
    const f = state.own.fila;
    let host = '—';
    try { host = new URL(C.SUPABASE_URL.trim()).host; } catch (_) { }
    box.replaceChildren(
      el('h2', null, 'Resumen'),
      el('p', { class: 'lead' }, 'Estado de tu sesión, tu autorización y el alcance de esta fase.'),
      el('div', { class: 'cards' },
        el('section', { class: 'card' }, el('h3', null, 'Sesión'), dl([
          ['Correo', u.email || '—'], ['Proveedor', (u.app_metadata && u.app_metadata.provider) || '—'], ['La sesión vence', state.session.expires_at ? fecha(state.session.expires_at * 1000) : '—']])),
        el('section', { class: 'card' }, el('h3', null, 'Tu autorización'), dl([
          ['Nombre', f.nombre || '—'], ['Rol', f.rol || '—'], ['Activo', f.activo === true ? 'Sí' : 'No'], ['Alta', (f.creado_en || f.created_at) ? fecha(f.creado_en || f.created_at) : '—']])),
        el('section', { class: 'card' }, el('h3', null, 'Conexión'), dl([['Proyecto', host], ['Bucket', C.STORAGE_BUCKET], ['Modo', esSuperAdmin(f) ? 'Control total (Superadmin)' : 'Solo consulta']])),
        el('section', { class: 'card' }, el('h3', null, 'Migración'), el('p', null, C.MIGRACION_INSTALADA ? 'Marcada como instalada en config.js (sin verificación contra Supabase).' : 'No verificada contra Supabase; no se afirma que esté instalada.')),
        el('section', { class: 'card' }, el('h3', null, 'Este panel'), el('ul', null,
          el('li', null, 'Usuarios, administradores, Admins Old, auxiliares y directivos.'),
          el('li', null, 'Editor de los 49 temas, INICIO, FIN, NOGIF y CONTACTOS.'),
          el('li', null, 'Historial y restauración. Storage del bucket privado.')))));
  }

  const RENDER = {
    resumen: (box) => vistaResumen(box),
    usuarios: (box, ctx) => window.AdminUsuarios.render(box, ctx),
    storage: (box, ctx) => window.AdminStorage.render(box, ctx),
    administradores: (box, ctx) => window.AdminAdministradores.render(box, ctx),
    admins_old: (box, ctx) => window.AdminAdminsOld.render(box, ctx),
    auxiliares: (box, ctx) => window.AdminAuxiliares.render(box, ctx),
    configuracion: (box, ctx) => window.AdminConfiguracion.render(box, ctx),
    editor_temas: (box, ctx) => window.AdminEditorTemas.render(box, ctx),
    directivos: (box, ctx) => window.AdminDirectivos.render(box, ctx),
    historial: (box, ctx) => window.AdminHistorial.render(box, ctx),
    plan_trabajo: (box, ctx) => window.AdminPlanTrabajo.render(box, ctx)
  };

  function ir() {
    const v = (location.hash || '#resumen').slice(1);
    const permitido = Object.prototype.hasOwnProperty.call(VISTAS, v) && document.querySelector('a.item[href="#' + v + '"]');
    const vista = permitido ? v : 'resumen';
    const box = document.getElementById('main');
    if (!box || !state.own) return;
    document.querySelectorAll('a.item').forEach((a) => {
      if (a.getAttribute('href') === '#' + vista) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = VISTAS[vista] + ' · Panel de administración';
    const mia = ++state.pasada;
    box.replaceChildren(el('p', { class: 'muted', role: 'status' }, 'Cargando…'));
    const ctx = { client: state.client, el, own: state.own, config: C, describirError: A.describirError };
    Promise.resolve().then(() => RENDER[vista](box, ctx)).catch((e) => {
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
    const esSuper = esSuperAdmin(f);
    const vis = Object.entries(VISTAS).filter(([k]) => {
      if (k === 'resumen' || k === 'plan_trabajo') return true;
      return esSuper;
    });
    side = el('aside', { class: 'side', id: 'lateral', 'aria-label': 'Módulos' },
      el('div', { class: 'brand' }, el('h1', null, 'Curso de Apologética Católica'), el('p', null, 'Panel de administración')),
      el('p', { class: 'grp' }, 'Módulos'),
      el('ul', null, vis.map(([k, t]) => el('li', null, el('a', { class: 'item', href: '#' + k }, t)))));

    root.replaceChildren(el('div', { class: 'layout' }, side, scrim,
      el('div', { class: 'main' },
        el('header', { class: 'top' }, menuBtn,
          esSuper ? el('a', { class: 'btn btn-sm', href: 'index.html?editar=1', style: 'text-decoration:none;' }, '✏️ Editar curso en vivo') : null,
          el('div', { class: 'who' }, el('strong', null, f.nombre || f.email), el('span', null, f.email + ' · ' + f.rol)),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => A.signOut() }, 'Cerrar sesión')),
        el('div', { class: 'ribbon', role: 'note' },
          el('strong', null, esSuper ? 'Superadministrador. ' : 'Sesión: ' + f.rol + '. '),
          esSuper ? 'Puedes administrar usuarios, contenido y materiales.' : 'Tu alcance depende de tu rol y de los permisos asignados.'),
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
    state.own = { fila, rol: fila ? String(fila.rol || '').trim().toLowerCase() : null, autorizado: ev.ok };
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


