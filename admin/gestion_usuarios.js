/* admin/gestion_usuarios.js — Operaciones de escritura. Solo superadmin. */
(function () {
  'use strict';

  const SUPER = 'hermanosenapologetica@gmail.com';
  const ROL_A_APARTADO = {
    superadmin: 'superadmin',
    admin: 'admin_nuevo',
    administrador: 'admin_nuevo',
    admin_nuevo: 'admin_nuevo',
    admin_old: 'admin_old',
    auxiliar: 'auxiliar',
    directivo: 'directivo'
  };

  async function verificarSuperadmin(client) {
    const { data, error } = await client.rpc('es_superadmin');
    if (error || !data) throw new Error('No tienes permiso de superadministrador para hacer esto.');
    return true;
  }

  function validarEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function claveUsuario(r) {
    return r && (r.id || r.email);
  }

  async function existeCorreo(client, email, excludeId = null, excludeEmail = null) {
    const { data, error } = await client
      .from('usuarios_autorizados')
      .select('id,email,eliminado_at')
      .ilike('email', email.trim());
    if (error) throw error;
    return (data || []).some((r) => {
      if (r.eliminado_at) return false;
      if (excludeId && r.id && r.id === excludeId) return false;
      if (excludeEmail && String(r.email).toLowerCase() === excludeEmail.toLowerCase()) return false;
      return true;
    });
  }

  function payloadAlta({ email, nombre, rol, apartado, puede_editar_contenido }) {
    const r = rol || 'admin';
    return {
      email: email.trim().toLowerCase(),
      nombre: String(nombre || '').trim(),
      rol: r,
      apartado: apartado || ROL_A_APARTADO[r] || 'sin_clasificar',
      activo: true,
      puede_editar_contenido: r === 'directivo' ? false : !!puede_editar_contenido,
      origen_registro: 'manual',
      autorizado_por: SUPER
    };
  }

  async function crearUsuario(client, datos) {
    await verificarSuperadmin(client);
    if (!validarEmail(datos.email)) throw new Error('El correo no tiene un formato válido.');
    if (datos.email.trim().toLowerCase() === SUPER) {
      throw new Error('No puedes registrar al superadministrador como usuario nuevo.');
    }
    if (await existeCorreo(client, datos.email)) {
      throw new Error('Ya existe un usuario con ese correo.');
    }
    const { error } = await client.from('usuarios_autorizados').insert([payloadAlta(datos)]);
    if (error) throw error;
  }

  function filtroId(q, id) {
    if (typeof id === 'string' && id.includes('@')) return q.eq('email', id);
    return q.eq('id', id);
  }

  async function actualizarUsuario(client, id, { nombre, email, rol, apartado, puede_editar_contenido }) {
    await verificarSuperadmin(client);
    const cambios = {};
    if (nombre !== undefined) cambios.nombre = nombre.trim();
    if (rol !== undefined) cambios.rol = rol;
    if (apartado !== undefined) cambios.apartado = apartado;
    if (puede_editar_contenido !== undefined) cambios.puede_editar_contenido = !!puede_editar_contenido;
    if (email !== undefined) {
      if (!validarEmail(email)) throw new Error('El correo no tiene un formato válido.');
      if (email.trim().toLowerCase() === SUPER) {
        throw new Error('No puedes cambiar el correo al del superadministrador.');
      }
      if (await existeCorreo(client, email, typeof id === 'string' && id.includes('@') ? null : id, typeof id === 'string' && id.includes('@') ? id : null)) {
        throw new Error('Ya existe otro usuario con ese correo.');
      }
      cambios.email = email.trim().toLowerCase();
    }
    const { error } = await filtroId(client.from('usuarios_autorizados').update(cambios), id);
    if (error) throw error;
  }

  async function toggleActivo(client, id, nuevoEstado) {
    await verificarSuperadmin(client);
    const { error } = await filtroId(client.from('usuarios_autorizados').update({ activo: nuevoEstado }), id);
    if (error) throw error;
  }

  async function toggleEdicion(client, id, nuevoEstado) {
    await verificarSuperadmin(client);
    const { error } = await filtroId(client.from('usuarios_autorizados').update({ puede_editar_contenido: !!nuevoEstado }), id);
    if (error) throw error;
  }

  async function toggleAuxiliaresGlobal(client, nuevoEstado) {
    await verificarSuperadmin(client);
    const { error } = await client.from('configuracion_sistema')
      .update({ valor: !!nuevoEstado, updated_by: SUPER, updated_at: new Date().toISOString() })
      .eq('clave', 'auxiliares_habilitados');
    if (error) throw error;
  }

  async function leerAuxiliaresGlobal(client) {
    const { data, error } = await client.from('configuracion_sistema').select('valor').eq('clave', 'auxiliares_habilitados').maybeSingle();
    if (error) return false;
    return data && data.valor === true;
  }

  async function eliminarUsuario(client, id) {
    await verificarSuperadmin(client);
    const ahora = new Date().toISOString();
    const { error } = await filtroId(
      client.from('usuarios_autorizados').update({
        activo: false,
        eliminado_at: ahora,
        eliminado_por: SUPER
      }),
      id
    );
    if (error) throw error;
  }

  async function previsualizarCargaMasiva(client, textoLista, rol) {
    const lineas = textoLista.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
    const validos = [];
    const invalidos = [];
    const duplicados = [];
    const vistos = new Set();

    for (const email of lineas) {
      if (!validarEmail(email)) { invalidos.push(email); continue; }
      const lower = email.toLowerCase();
      if (vistos.has(lower)) { duplicados.push(email + ' (repetido en la lista)'); continue; }
      if (lower === SUPER) { invalidos.push(email + ' (superadmin)'); continue; }
      if (await existeCorreo(client, email)) { duplicados.push(email + ' (ya existe)'); continue; }
      vistos.add(lower);
      validos.push(payloadAlta({ email: lower, nombre: '', rol: rol }));
    }
    return { validos, invalidos, duplicados };
  }

  async function confirmarCargaMasiva(client, validos) {
    await verificarSuperadmin(client);
    if (validos.length === 0) return { agregados: 0, error: null };
    const { error } = await client.from('usuarios_autorizados').insert(validos);
    if (error) return { agregados: 0, error: error.message };
    return { agregados: validos.length, error: null };
  }

  async function copiarAlPortapapeles(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(texto);
    } else {
      const ta = document.createElement('textarea');
      ta.value = texto; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    }
  }

  async function listarPorRoles(client, roles, columnas) {
    const cols = columnas || 'id,nombre,email,rol,apartado,activo,puede_editar_contenido,creado_en,created_at,eliminado_at';
    let q = client.from('usuarios_autorizados').select(cols);
    if (roles && roles.length) q = q.in('rol', roles);
    const { data, error } = await q.order('email');
    if (error) throw error;
    return (data || []).filter((r) => !r.eliminado_at);
  }

  window.GestionUsuarios = {
    crearUsuario, actualizarUsuario, toggleActivo, toggleEdicion,
    toggleAuxiliaresGlobal, leerAuxiliaresGlobal, eliminarUsuario,
    previsualizarCargaMasiva, confirmarCargaMasiva, validarEmail,
    copiarAlPortapapeles, listarPorRoles, claveUsuario
  };
})();
