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
  COLUMNAS_USUARIOS: "id,email,nombre,rol,apartado,activo,creado_en,created_at,puede_editar_contenido,eliminado_at",
  ROLES_PANEL: ["superadmin", "admin", "administrador", "admin_nuevo", "admin_old", "auxiliar", "directivo"],
  ROLES_CONFIRMADOS: ["superadmin", "admin", "administrador", "admin_nuevo", "admin_old", "auxiliar", "directivo"],

  STORAGE_BUCKET: "assets",

  // La migración de Fase 2 ya está instalada
  MIGRACION_INSTALADA: true,

  MAX_USUARIOS: 500,
  STORAGE_PAGINA: 100
});