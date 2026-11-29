/* admin/gestion_usuarios.js — Operaciones de escritura. Solo superadmin. */
(function () {
  'use strict';

  async function verificarSuperadmin(client) {
    const { data, error } = await client.rpc('es_superadmin');
    if (error || !data) throw new Error('No tienes permiso de superadministrador para hacer esto.');
    return true;
  }

  function validarEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  }

  async function existeCorreo(client, email, excludeId = null) {
    const { data, error } = await client.from('usuarios_autorizados').select('id').ilike('email', email.trim());
    if (error) throw error;
    if (!data || data.length === 0) return false;
    // Si estamos editando, ignorar el propio ID. Si hay otro con ese correo, es duplicado.
    return data.some(r => r.id !== excludeId);
  }

  async function crearUsuario(client, { email, nombre, rol }) {
    await verificarSuperadmin(client);
    if (!validarEmail(email)) throw new Error('El correo no tiene un formato válido.');
    if (email.trim().toLowerCase() === 'hermanosenapologetica@gmail.com') {
      throw new Error('No puedes registrar al superadministrador como usuario nuevo.');
    }
    if (await existeCorreo(client, email)) {
      throw new Error('Ya existe un usuario con ese correo.');
    }
    const { error } = await client.from('usuarios_autorizados').insert([{
      email: email.trim().toLowerCase(),
      nombre: nombre.trim(),
      rol: rol,
      activo: true,
      puede_editar_contenido: false,
      creado_por: 'hermanosenapologetica@gmail.com'
    }]);
    if (error) throw error;
  }

  async function actualizarUsuario(client, id, { nombre, email }) {
    await verificarSuperadmin(client);
    const cambios = {};
    if (nombre !== undefined) cambios.nombre = nombre.trim();
    if (email !== undefined) {
      if (!validarEmail(email)) throw new Error('El correo no tiene un formato válido.');
      if (email.trim().toLowerCase() === 'hermanosenapologetica@gmail.com') {
        throw new Error('No puedes cambiar el correo al del superadministrador.');
      }
      if (await existeCorreo(client, email, id)) {
        throw new Error('Ya existe otro usuario con ese correo.');
      }
      cambios.email = email.trim().toLowerCase();
    }
    const { error } = await client.from('usuarios_autorizados').update(cambios).eq('id', id);
    if (error) throw error;
  }

  async function toggleActivo(client, id, nuevoEstado) {
    await verificarSuperadmin(client);
    const { error } = await client.from('usuarios_autorizados').update({ activo: nuevoEstado }).eq('id', id);
    if (error) throw error;
  }

  async function toggleAuxiliaresGlobal(client, nuevoEstado) {
    await verificarSuperadmin(client);
    const { error } = await client.from('configuracion_panel').update({ valor: nuevoEstado }).eq('clave', 'auxiliares_habilitados');
    if (error) throw error;
  }

  async function leerAuxiliaresGlobal(client) {
    const { data, error } = await client.from('configuracion_panel').select('valor').eq('clave', 'auxiliares_habilitados').single();
    if (error) return false;
    return data.valor;
  }

  async function eliminarUsuario(client, id) {
    await verificarSuperadmin(client);
    const { error } = await client.from('usuarios_autorizados').delete().eq('id', id);
    if (error) throw error;
  }

  async function previsualizarCargaMasiva(client, textoLista, rol) {
    const lineas = textoLista.split(/[\n,;]+/).map(l => l.trim()).filter(Boolean);
    const validos = [];
    const invalidos = [];
    const duplicados = [];
    const vistos = new Set();

    for (const email of lineas) {
      if (!validarEmail(email)) { invalidos.push(email); continue; }
      const lower = email.toLowerCase();
      if (vistos.has(lower)) { duplicados.push(email + ' (repetido en la lista)'); continue; }
      if (lower === 'hermanosenapologetica@gmail.com') { invalidos.push(email + ' (superadmin)'); continue; }
      if (await existeCorreo(client, email)) { duplicados.push(email + ' (ya existe)'); continue; }
      vistos.add(lower);
      validos.push({ email: lower, nombre: '', rol: rol, activo: true, puede_editar_contenido: false, creado_por: 'hermanosenapologetica@gmail.com' });
    }
    return { validos, invalidos, duplicados };
  }

  async function confirmarCargaMasiva(client, validos) {
    await verificarSuperadmin(client);
    if (validos.length === 0) return { agregados: 0, error: null };
    const { error } = await client.from('usuarios_autorizados').insert(validos); // SIN .select()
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

  window.GestionUsuarios = { crearUsuario, actualizarUsuario, toggleActivo, toggleAuxiliaresGlobal, leerAuxiliaresGlobal, eliminarUsuario, previsualizarCargaMasiva, confirmarCargaMasiva, validarEmail, copiarAlPortapapeles };
})();
