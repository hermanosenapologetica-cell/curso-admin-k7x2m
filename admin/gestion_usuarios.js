/* admin/gestion_usuarios.js — Operaciones de escritura. Solo superadmin. */
(function () {
  'use strict';

  async function verificarSuperadmin(client) {
    const { data, error } = await client.rpc('es_superadmin');
    if (error || !data) throw new Error('No tienes permiso de superadministrador para hacer esto.');
    return true;
  }

  async function crearUsuario(client, { email, nombre, rol, puede_editar_contenido }) {
    await verificarSuperadmin(client);
    if (email.trim().toLowerCase() === 'hermanosenapologetica@gmail.com') {
      throw new Error('No puedes registrar al superadministrador como usuario nuevo.');
    }
    const { data, error } = await client.from('usuarios_autorizados').insert([{
      email: email.trim().toLowerCase(),
      nombre: nombre.trim(),
      rol: rol,
      activo: true,
      puede_editar_contenido: !!puede_editar_contenido,
      creado_por: 'hermanosenapologetica@gmail.com'
    }]);
    if (error) throw error;
    return data;
  }

  async function actualizarNombre(client, id, nuevoNombre) {
    await verificarSuperadmin(client);
    const { error } = await client.from('usuarios_autorizados').update({ nombre: nuevoNombre }).eq('id', id);
    if (error) throw error;
  }

  async function toggleActivo(client, id, nuevoEstado) {
    await verificarSuperadmin(client);
    const { error } = await client.from('usuarios_autorizados').update({ activo: nuevoEstado }).eq('id', id);
    if (error) throw error;
  }

  async function toggleEditarContenido(client, id, nuevoEstado) {
    await verificarSuperadmin(client);
    const { error } = await client.from('usuarios_autorizados').update({ puede_editar_contenido: nuevoEstado }).eq('id', id);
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

  window.GestionUsuarios = { crearUsuario, actualizarNombre, toggleActivo, toggleEditarContenido, toggleAuxiliaresGlobal, leerAuxiliaresGlobal, eliminarUsuario };
})();
