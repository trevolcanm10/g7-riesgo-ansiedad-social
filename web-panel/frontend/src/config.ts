/**
 * Configuracion del panel, leida del entorno de Vite.
 *
 * La clave de suscripcion de APIM queda embebida en el bundle del navegador.
 * Es aceptable para la demostracion institucional con una suscripcion
 * limitada y revocable; en produccion requiere un intermediario backend.
 */
export const config = {
  mode: import.meta.env.VITE_API_MODE || 'APIM',
  baseUrl: (
    import.meta.env.VITE_APIM_BASE_URL || 'https://apim-g7-riesgo-ansiedad.azure-api.net'
  ).replace(/\/$/, ''),
  key: import.meta.env.VITE_APIM_SUBSCRIPTION_KEY || '',
  localUsersUrl: import.meta.env.VITE_LOCAL_USERS_URL || 'http://localhost:5000',
  localPanelUrl: import.meta.env.VITE_LOCAL_PANEL_URL || 'http://localhost:5005',
  directUsersUrl: import.meta.env.VITE_DIRECT_USERS_URL || '',
  directPanelUrl: import.meta.env.VITE_DIRECT_PANEL_URL || '',
  localCitasUrl: import.meta.env.VITE_LOCAL_CITAS_URL || 'http://localhost:3004',
  localOrientacionUrl: import.meta.env.VITE_LOCAL_ORIENTACION_URL || 'http://localhost:5002',
  localSupportUrl: import.meta.env.VITE_LOCAL_SUPPORT_URL || 'http://localhost:5003',
  directCitasUrl: import.meta.env.VITE_DIRECT_CITAS_URL || 'https://g7-riesgo-ansiedad-citas.onrender.com',
  directOrientacionUrl: import.meta.env.VITE_DIRECT_ORIENTACION_URL || 'https://g7-orientacion.onrender.com',
  directSupportUrl: import.meta.env.VITE_DIRECT_SUPPORT_URL || 'https://g7-academic-support.onrender.com',
  citasPath: import.meta.env.VITE_APIM_CITAS_PATH || '/c',
  riskEvaluationPath: import.meta.env.VITE_APIM_RISK_EVALUATION_PATH || '/re',
  predictionPath: import.meta.env.VITE_APIM_PREDICTION_PATH || '/p',
  agendaPath: import.meta.env.VITE_APIM_AGENDA_PATH || '/agenda',
  orientacionPath: import.meta.env.VITE_APIM_ORIENTACION_PATH || '/o',
  supportPath: (import.meta.env.VITE_API_MODE || 'APIM') === 'APIM'
    ? import.meta.env.VITE_APIM_SUPPORT_PATH || '/as'
    : '/academic-support',
  panelPath: ['LOCAL', 'DIRECT'].includes(import.meta.env.VITE_API_MODE || '')
    ? '/api/panel'
    : import.meta.env.VITE_APIM_PANEL_PATH || '/ps/api/panel',
  // Sufijo del microservicio de usuarios dentro de APIM. La ruta confirmada
  // por el equipo es /u/users (misma convencion que usa la app movil en
  // frontend/APIM.md).
  usersPath: ['LOCAL', 'DIRECT'].includes(import.meta.env.VITE_API_MODE || '')
    ? '/users'
    : import.meta.env.VITE_APIM_USERS_PATH || '/u/users',
};
