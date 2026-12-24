/* admin/config.js
 * Única parte que debes editar. Solo valores PÚBLICOS:
 *  - la URL del proyecto de Supabase
 *  - la clave "publishable" (antes llamada anon key)
 * NUNCA pegues aquí service_role, sb_secret_* ni contraseñas.
 */
window.ADMIN_CONFIG = Object.freeze({
  SUPABASE_URL: "https://leawakiobultvuuxyuip.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_unEuEXZZZJBdAPQe-WP1GA__ZaPi9Ea",

  // Confirmado el 29-nov-2026 (tabla ampliada en Fase 2)
  TABLA_USUARIOS: "usuarios_autorizados",
    COLUMNAS_USUARIOS: "id,email,nombre,rol,apartado,activo,created_at,puede_editar_contenido,autorizado_por,eliminado_at",
  // Oficina de administración: independiente y privada. Solo Edgar superadministrador.
  SUPERADMIN_EMAIL: "hermanosenapologetica@gmail.com",
  ROLES_PANEL: ["superadmin"],
  ROLES_CONFIRMADOS: ["superadmin", "admin", "administrador", "admin_nuevo", "admin_old", "auxiliar", "directivo"],

  STORAGE_BUCKET: "assets",

  // Migración de Fase 2 NO verificada contra Supabase: no afirmar que esté instalada.
  MIGRACION_INSTALADA: false,

  MAX_USUARIOS: 500,
  STORAGE_PAGINA: 100
});