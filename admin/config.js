/* admin/config.js
 * Única parte que debes editar. Solo valores PÚBLICOS:
 *  - la URL del proyecto de Supabase
 *  - la clave "publishable" (antes llamada anon key)
 * NUNCA pegues aquí service_role, sb_secret_* ni contraseñas.
 */
window.ADMIN_CONFIG = Object.freeze({
  SUPABASE_URL: "https://leawakiobultvuuxyuip.supabase.co",          // https://<proyecto>.supabase.co
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_unEuEXZZZJBdAPQe-WP1GA__ZaPi9Ea",

  // Confirmado el 28-nov-2026 (tabla original, 6 columnas)
  TABLA_USUARIOS: "usuarios_autorizados",
  COLUMNAS_USUARIOS: "id,email,nombre,rol,activo,creado_en",
  // Únicos roles que permite hoy el CHECK usuarios_autorizados_rol_check
  ROLES_CONFIRMADOS: ["superadmin", "directivo"],

  STORAGE_BUCKET: "assets",

  // Indicador informativo. En la Fase 1 NO habilita ninguna función.
  MIGRACION_INSTALADA: false,

  MAX_USUARIOS: 500,
  STORAGE_PAGINA: 100
});
