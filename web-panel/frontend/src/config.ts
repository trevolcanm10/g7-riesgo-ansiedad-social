/**
 * Configuracion del panel, leida del entorno de Vite.
 *
 * La clave de suscripcion de APIM queda embebida en el bundle del navegador.
 * Es aceptable para la demostracion institucional con una suscripcion
 * limitada y revocable; en produccion requiere un intermediario backend.
 *
 * En desarrollo se puede activar el proxy de Vite (VITE_DEV_PROXY=true): el
 * navegador llama a su propio origen y el servidor de desarrollo reenvia las
 * peticiones al APIM y al microservicio del panel. Asi no hace falta ni la
 * ruta /panel del APIM ni una politica de CORS en el gateway.
 */

/**
 * Indica si el navegador llama a su propio origen en vez de al APIM.
 */
const devProxy = import.meta.env.VITE_DEV_PROXY === 'true';

export const config = {
  // Con el proxy activo las rutas quedan relativas al origen del navegador.
  baseUrl: devProxy
    ? ''
    : (
        import.meta.env.VITE_APIM_BASE_URL || 'https://apim-g7-riesgo-ansiedad.azure-api.net'
      ).replace(/\/$/, ''),
  key: import.meta.env.VITE_APIM_SUBSCRIPTION_KEY || '',
  panelPath: import.meta.env.VITE_APIM_PANEL_PATH || '/panel/api/panel',
  // Sufijo del microservicio de usuarios dentro de APIM. La ruta confirmada
  // por el equipo es /u/users (misma convencion que usa la app movil en
  // frontend/APIM.md).
  usersPath: import.meta.env.VITE_APIM_USERS_PATH || '/u/users',
  devProxy,
};
