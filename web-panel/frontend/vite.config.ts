import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  // Se cargan todas las variables del entorno, no solo las VITE_: la clave de
  // suscripcion se queda en el servidor de desarrollo y no se incrusta en el
  // bundle del navegador.
  const entorno = loadEnv(mode, process.cwd(), '');

  const usarProxy = entorno.VITE_DEV_PROXY === 'true';
  const claveSuscripcion = entorno.APIM_SUBSCRIPTION_KEY || '';
  const apim = entorno.VITE_APIM_BASE_URL || 'https://apim-g7-riesgo-ansiedad.azure-api.net';
  const panel = entorno.PANEL_BASE_URL || 'http://127.0.0.1:5005';
  const cabecerasProxy: Record<string, string> = claveSuscripcion
    ? { 'Ocp-Apim-Subscription-Key': claveSuscripcion }
    : {};

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5174,
      // En desarrollo el navegador habla con su propio origen: asi no hace
      // falta una politica de CORS en el APIM ni la ruta /panel todavia.
      proxy: usarProxy
        ? {
            '/u': {
              target: apim,
              changeOrigin: true,
              secure: true,
              headers: cabecerasProxy,
            },
            '/panel/api/panel': {
              target: panel,
              changeOrigin: true,
              secure: true,
              rewrite: (ruta: string) => ruta.replace(/^\/panel\/api\/panel/, '/api/panel'),
            },
          }
        : undefined,
    },
  };
});
