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

  const ROLES_VALIDOS = ['superadmin', 'admin', 'administrador', 'admin_nuevo', 'admin_old', 'auxiliar', 'directivo', 'alumno', 'consulta', 'usuario'];
  const APARTADOS_VALIDOS = ['superadmin', 'admin_nuevo', 'admin_old', 'auxiliar', 'directivo', 'sin_clasificar'];

  // Valida tipos y valores; devuelve {rol, apartado} normalizados (undefined si no vienen).
  function validarRolApartadoNombre(datos) {
    const out = {};
    if (!datos || typeof datos !== 'object') throw new Error('Datos de usuario no válidos.');
    if (datos.nombre !== undefined && datos.nombre !== null && typeof datos.nombre !== 'string') {
      throw new Error('El nombre debe ser texto.');
    }
    if (datos.rol !== undefined && datos.rol !== null && datos.rol !== '') {
      if (typeof datos.rol !== 'string' || !ROLES_VALIDOS.includes(datos.rol.trim().toLowerCase())) {
        throw new Error('Rol no válido: ' + String(datos.rol));
      }
      out.rol = datos.rol.trim().toLowerCase();
    }
    if (datos.apartado !== undefined && datos.apartado !== null && datos.apartado !== '') {
      if (typeof datos.apartado !== 'string' || !APARTADOS_VALIDOS.includes(datos.apartado.trim().toLowerCase())) {
        throw new Error('Apartado no válido: ' + String(datos.apartado));
      }
      out.apartado = datos.apartado.trim().toLowerCase();
    }
    return out;
  }

  async function existeCorreo(client, email, excludeId = null, excludeEmail = null) {
    const objetivo = String(email || '').trim().toLowerCase();
    const patron = objetivo.replace(/[\\%_]/g, '\\$&');
    const { data, error } = await client
      .from('usuarios_autorizados')
      .select('*')
      .ilike('email', patron);
    if (error) throw error;
    return (data || []).some((r) => {
      if (String(r.email || '').trim().toLowerCase() !== objetivo) return false;
      if (r.eliminado_at) return false;
      if (excludeId && r.id && r.id === excludeId) return false;
      if (excludeEmail && String(r.email).trim().toLowerCase() === String(excludeEmail).trim().toLowerCase()) return false;
      return true;
    });
  }

  function payloadAlta({ email, nombre, rol, apartado, puede_editar_contenido, origen_registro, certificado_apologista, certificado_leyenda, notas }) {
    const r = rol || 'administrador';
    const base = {
      email: email.trim().toLowerCase(),
      nombre: String(nombre || '').trim(),
      rol: r,
      apartado: apartado || ROL_A_APARTADO[r] || 'sin_clasificar',
      activo: true,
      puede_editar_contenido: r === 'directivo' ? false : !!puede_editar_contenido,
      origen_registro: origen_registro || 'manual',
      autorizado_por: SUPER
    };
    if (certificado_apologista !== undefined) base.certificado_apologista = !!certificado_apologista;
    if (certificado_leyenda !== undefined) base.certificado_leyenda = String(certificado_leyenda || '');
    if (notas !== undefined && String(notas || '').trim()) base.notas = String(notas).trim();
    return base;
  }

  async function crearUsuario(client, datos) {
    await verificarSuperadmin(client);
    const norm = validarRolApartadoNombre(datos);
    if (typeof datos.email !== 'string' || !validarEmail(datos.email)) throw new Error('El correo no tiene un formato válido.');
    if (datos.email.trim().toLowerCase() === SUPER) {
      throw new Error('No puedes registrar al superadministrador como usuario nuevo.');
    }
    if (await existeCorreo(client, datos.email)) {
      throw new Error('Ya existe un usuario con ese correo.');
    }
    const { error } = await client.from('usuarios_autorizados').insert([payloadAlta({ ...datos, ...norm })]);
    if (error) throw error;
  }

  function filtroId(q, id) {
    if (typeof id === 'string' && id.includes('@')) return q.eq('email', id);
    return q.eq('id', id);
  }

  async function actualizarUsuario(client, id, cambiosIn) {
    await verificarSuperadmin(client);
    const { nombre, email, puede_editar_contenido } = cambiosIn || {};
    const norm = validarRolApartadoNombre(cambiosIn || {});
    const cambios = {};
    if (nombre !== undefined) cambios.nombre = nombre === null ? '' : nombre.trim();
    if (norm.rol !== undefined) cambios.rol = norm.rol;
    if (norm.apartado !== undefined) cambios.apartado = norm.apartado;
    if (puede_editar_contenido !== undefined) cambios.puede_editar_contenido = !!puede_editar_contenido;
    if (email !== undefined) {
      if (typeof email !== 'string' || !validarEmail(email)) throw new Error('El correo no tiene un formato válido.');
      if (email.trim().toLowerCase() === SUPER) {
        throw new Error('No puedes cambiar el correo al del superadministrador.');
      }
      if (await existeCorreo(client, email, typeof id === 'string' && id.includes('@') ? null : id, typeof id === 'string' && id.includes('@') ? id : null)) {
        throw new Error('Ya existe otro usuario con ese correo.');
      }
      cambios.email = email.trim().toLowerCase();
    }
    await verificarFilas(filtroId(client.from('usuarios_autorizados').update(cambios), id),
      'No se encontró el usuario a actualizar. Recarga la lista.');
  }

  // Ejecuta update/upsert y exige al menos una fila afectada.
  async function verificarFilas(query, mensaje) {
    const { data, error } = await query.select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error(mensaje || 'No se actualizó ninguna fila. Recarga la lista e inténtalo de nuevo.');
    return data;
  }

  async function toggleActivo(client, id, nuevoEstado) {
    await verificarSuperadmin(client);
    await verificarFilas(filtroId(client.from('usuarios_autorizados').update({ activo: !!nuevoEstado }), id),
      'No se encontró el usuario para cambiar su estado. Recarga la lista.');
  }

  async function toggleEdicion(client, id, nuevoEstado) {
    await verificarSuperadmin(client);
    await verificarFilas(filtroId(client.from('usuarios_autorizados').update({ puede_editar_contenido: !!nuevoEstado }), id),
      'No se encontró el usuario para cambiar su permiso de edición. Recarga la lista.');
  }

  async function toggleAuxiliaresGlobal(client, nuevoEstado) {
    await verificarSuperadmin(client);
    const { data, error } = await client.from('configuracion_sistema')
      .upsert({ clave: 'auxiliares_habilitados', valor: !!nuevoEstado, updated_by: SUPER, updated_at: new Date().toISOString() },
        { onConflict: 'clave' })
      .select('clave');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('No se guardó el ajuste de auxiliares.');
  }

  async function leerAuxiliaresGlobal(client) {
    const { data, error } = await client.from('configuracion_sistema').select('valor').eq('clave', 'auxiliares_habilitados').maybeSingle();
    if (error) return false;
    return data && data.valor === true;
  }

  async function eliminarUsuario(client, id) {
    await verificarSuperadmin(client);
    const ahora = new Date().toISOString();
    await verificarFilas(filtroId(
      client.from('usuarios_autorizados').update({
        activo: false,
        eliminado_at: ahora,
        eliminado_por: SUPER
      }),
      id
    ), 'No se encontró el usuario para enviarlo a la papelera. Recarga la lista.');
  }

  async function restaurarUsuario(client, id) {
    await verificarSuperadmin(client);
    const { data, error } = await filtroId(client.from('usuarios_autorizados').select('*'), id);
    if (error) throw error;
    const fila = (data || []).find((r) => r.eliminado_at);
    if (!fila) throw new Error('No se encontró ese usuario en la papelera. Recarga la lista.');
    const objetivo = String(fila.email || '').trim().toLowerCase();
    const patron = objetivo.replace(/[\\%_]/g, '\\$&');
    const dup = await client.from('usuarios_autorizados').select('*').ilike('email', patron);
    if (dup.error) throw dup.error;
    const hayActivo = (dup.data || []).some((r) =>
      String(r.email || '').trim().toLowerCase() === objetivo
      && !r.eliminado_at && r.activo === true
      && !(fila.id && r.id && r.id === fila.id));
    if (hayActivo) {
      throw new Error('Ya existe un usuario activo con ese correo; no se restauró el de la papelera.');
    }
    let q = client.from('usuarios_autorizados')
      .update({ eliminado_at: null, eliminado_por: null, activo: true });
    q = fila.id ? q.eq('id', fila.id) : q.eq('email', fila.email).not('eliminado_at', 'is', null);
    await verificarFilas(q, 'No se restauró ninguna fila. Recarga la lista.');
    return fila;
  }

  function parsearLineaMasiva(linea) {
    const mAng = /^(.+?)\s*<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>\s*$/.exec(linea);
    if (mAng) return [{ nombre: mAng[1].trim().replace(/^["']|["']$/g, ''), email: mAng[2].trim() }];
    const partes = linea.split(/[;,]+/).map((p) => p.trim()).filter(Boolean);
    if (partes.length === 2 && !validarEmail(partes[0]) && validarEmail(partes[1])) {
      return [{ nombre: partes[0], email: partes[1] }];
    }
    return partes.map((p) => ({ nombre: '', email: p }));
  }

  async function previsualizarCargaMasiva(client, textoLista, rol, extra) {
    const filasBrutas = String(textoLista || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const entradas = filasBrutas.flatMap(parsearLineaMasiva);
    const validos = [];
    const invalidos = [];
    const duplicados = [];
    const vistos = new Set();

    for (const item of entradas) {
      const email = item.email;
      if (!validarEmail(email)) { invalidos.push(email); continue; }
      const lower = email.toLowerCase();
      if (vistos.has(lower)) { duplicados.push(email + ' (repetido en la lista)'); continue; }
      if (lower === SUPER) { invalidos.push(email + ' (superadmin)'); continue; }
      if (await existeCorreo(client, email)) { duplicados.push(email + ' (ya existe)'); continue; }
      vistos.add(lower);
      validos.push(payloadAlta(Object.assign({ email: lower, nombre: item.nombre || '', rol: rol }, extra || {})));
    }
    return { validos, invalidos, duplicados };
  }

  // Inserta fila por fila: un fallo no tumba al resto.
  // Devuelve {agregados, error, errores:[{email,error}]}; `error` solo viene
  // si no se agregó ninguno (compatibilidad con llamadores que lo tratan
  // como fallo total); en éxito parcial, el detalle va en `errores`.
  async function confirmarCargaMasiva(client, validos) {
    await verificarSuperadmin(client);
    const lista = Array.isArray(validos) ? validos : [];
    let agregados = 0;
    const errores = [];
    for (const fila of lista) {
      const email = fila && typeof fila.email === 'string' ? fila.email : '';
      try {
        validarRolApartadoNombre(fila);
        if (!validarEmail(email)) throw new Error('El correo no tiene un formato válido.');
        const { data, error } = await client.from('usuarios_autorizados').insert([fila]).select('id');
        if (error) throw error;
        if (!data || data.length === 0) throw new Error('No se insertó la fila.');
        agregados += 1;
      } catch (e) {
        errores.push({ email, error: String((e && e.message) || e) });
      }
    }
    const error = errores.length && agregados === 0
      ? errores.map((e) => (e.email ? e.email + ': ' : '') + e.error).join(' · ')
      : null;
    return { agregados, error, errores };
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
    const cols = columnas || '*';
    let q = client.from('usuarios_autorizados').select(cols);
    if (roles && roles.length) q = q.in('rol', roles);
    const { data, error } = await q.order('email');
    if (error) throw error;
    return (data || []).filter((r) => !r.eliminado_at);
  }

  window.GestionUsuarios = {
    crearUsuario, actualizarUsuario, toggleActivo, toggleEdicion,
    toggleAuxiliaresGlobal, leerAuxiliaresGlobal, eliminarUsuario, restaurarUsuario,
    previsualizarCargaMasiva, confirmarCargaMasiva, validarEmail,
    copiarAlPortapapeles, listarPorRoles, claveUsuario
  };
})();
