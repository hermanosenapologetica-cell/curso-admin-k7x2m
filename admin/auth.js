/* admin/auth.js — Sesión y verificación de la propia autorización.
 * Solo lee. No escribe nada en Supabase.
 * El cliente usa las opciones por defecto de supabase-js: si este panel se
 * abre en el mismo origen que index.html, comparte su sesión de Google.
 */
(function () {
  'use strict';
  const C = window.ADMIN_CONFIG;
  let client = null;

  const esMarcador = (v) => typeof v !== 'string' || !v.trim() || v.startsWith('PEGAR_AQUI');

  function esClaveSecreta(k) {
    if (/^sb_secret_/.test(k)) return true;
    const p = k.split('.');
    if (p.length !== 3) return false;
    try {
      const j = JSON.parse(atob(p[1].replace(/-/g, '+').replace(/_/g, '/')));
      return j.role === 'service_role';
    } catch (_) { return false; }
  }

  function configIssues() {
    const out = [];
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      out.push('No se cargó la librería supabase-js. Revisa tu conexión a internet.');
    }
    if (esMarcador(C.SUPABASE_URL)) {
      out.push('Falta SUPABASE_URL en admin/config.js.');
    } else if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(C.SUPABASE_URL.trim())) {
      out.push('SUPABASE_URL debe tener el formato https://<proyecto>.supabase.co.');
    }
    if (esMarcador(C.SUPABASE_PUBLISHABLE_KEY)) {
      out.push('Falta SUPABASE_PUBLISHABLE_KEY en admin/config.js.');
    } else if (esClaveSecreta(C.SUPABASE_PUBLISHABLE_KEY.trim())) {
      out.push('La clave configurada es secreta (service_role). Retírala y usa solo la clave publishable.');
    }
    return out;
  }

  function init() {
    if (configIssues().length) throw new Error('Configuración incompleta.');
    client = window.supabase.createClient(C.SUPABASE_URL.trim(), C.SUPABASE_PUBLISHABLE_KEY.trim());
    return client;
  }

  const getSession = () => client.auth.getSession();
  const onChange = (cb) => client.auth.onAuthStateChange(cb);

  function signIn() {
    return client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
  }
  // scope local: solo cierra la sesión de este navegador.
  const signOut = () => client.auth.signOut({ scope: 'local' });

  function describirError(e) {
    if (!e) return 'Error desconocido.';
    const code = String(e.code || e.statusCode || e.status || '');
    const msg = String(e.message || e.error || '');
    if (code === '42501' || code === '403' || /row-level security|permission denied|not authorized|unauthorized/i.test(msg)) {
      return 'Las políticas de seguridad (RLS) actuales no permiten esta consulta. El panel no intenta saltarlas.';
    }
    if (code === 'PGRST301' || /jwt/i.test(msg)) {
      return 'Tu sesión no es válida o expiró. Cierra sesión y vuelve a entrar.';
    }
    if (code === '42P01' || code === 'PGRST205' || code === '404' || /does not exist|not found/i.test(msg)) {
      return 'El recurso no existe o no está disponible para tu cuenta.';
    }
    if (/failed to fetch|network/i.test(msg)) {
      return 'No se pudo conectar con Supabase. Revisa tu conexión y la URL de config.js.';
    }
    return 'No se pudo completar la consulta: ' + msg;
  }

  // Lee solo TU fila (filtrada por tu correo). Las columnas son las 6 confirmadas.
  async function cargarMiFila(email) {
    const patron = String(email || '').trim().toLowerCase().replace(/[\\%_]/g, '\\$&');
    const { data, error } = await client
      .from(C.TABLA_USUARIOS).select(C.COLUMNAS_USUARIOS).ilike('email', patron).limit(5);
    if (error) return { fila: null, error };
    const propio = String(email).trim().toLowerCase();
    const fila = (data || []).find((r) => String(r.email || '').trim().toLowerCase() === propio) || null;
    return { fila, error: null };
  }

  // Evaluación informativa. La seguridad real la aplican las políticas RLS en Supabase.
  function evaluar(fila) {
    if (!fila) return { ok: false, motivo: 'Tu correo no aparece en la lista de usuarios autorizados.' };
    if (fila.activo !== true) return { ok: false, motivo: 'Tu registro está marcado como inactivo.' };
    if (fila.eliminado_at) {
      return { ok: false, motivo: 'Tu registro fue enviado a la papelera. Contacta al superadministrador.' };
    }
    const roles = C.ROLES_PANEL || C.ROLES_CONFIRMADOS;
    if (!roles.includes(fila.rol)) {
      return { ok: false, motivo: 'Tu rol («' + fila.rol + '») no puede entrar a este panel. Usa la vista del curso.' };
    }
    return { ok: true, motivo: '' };
  }

  window.AdminAuth = { configIssues, init, getSession, onChange, signIn, signOut, describirError, cargarMiFila, evaluar };
})();
