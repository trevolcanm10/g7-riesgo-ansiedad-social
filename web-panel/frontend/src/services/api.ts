/**
 * Cliente HTTP del panel institucional.
 *
 * Selecciona el destino configurado y adjunta la clave solo en modo APIM.
 */
import { config } from '../config';

/**
 * Milisegundos de espera maxima antes de abandonar una peticion.
 *
 * El plan gratuito de Render puede tardar hasta un minuto y medio en
 * despertar: 60 s cubren ese arranque sin dejar la interfaz colgada.
 */
export const TIMEOUT_MS = 60000;

/**
 * Manejador que el contexto de sesion registra para cerrar la sesion cuando
 * el servicio responde 401.
 *
 * Vive aqui para que `api.ts` no dependa de `app/`: el cliente HTTP no sabe
 * nada de React ni del enrutado.
 */
type ManejadorSesion = () => void;

let manejadorSesion: ManejadorSesion | null = null;

/**
 * Registra el manejador que se invoca cuando una peticion recibe un 401.
 *
 * Pasar null elimina el manejador registrado.
 */
export function registrarManejadorDeSesion(handler: ManejadorSesion | null): void {
  manejadorSesion = handler;
}

/**
 * Avisa al contexto de sesion que el token dejo de ser valido.
 */
function notificarSesionRechazada(): void {
  if (!manejadorSesion) return;

  try {
    manejadorSesion();
  } catch {
    // Un manejador con fallo no puede romper la peticion en curso.
  }
}

/**
 * Traduce un codigo HTTP a un mensaje comprensible para el personal.
 */
export function httpError(status: number, retry?: string | null): string {
  if (status === 400) return 'Revisa los datos enviados. El servicio rechazó la solicitud.';
  if (status === 401) return 'Tu sesión expiró o el acceso fue rechazado. Inicia sesión nuevamente.';
  if (status === 403) return 'Tu rol no tiene permiso para usar el panel institucional.';
  if (status === 404) return 'No se encontró la ruta del servicio. Contacta al responsable de la plataforma.';
  if (status === 409) return 'Ya existe un registro con esos datos.';
  if (status === 429) {
    return `Se alcanzó el límite de solicitudes. Inténtalo más tarde.${
      retry && /^\d+$/.test(retry) ? ` Espera ${retry} segundos.` : ''
    }`;
  }
  if (status >= 500) return 'El servicio no está disponible en este momento. Inténtalo más tarde.';
  return 'No se pudo completar la solicitud. Inténtalo de nuevo.';
}

/** Error de API con el mensaje ya traducido al español. */
export class ApiError extends Error {
  readonly status: number;

  constructor(mensaje: string, status: number) {
    super(mensaje);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * Valida la configuracion del gateway antes de enviar una peticion.
 */
function validarConfiguracion(ruta: string): string {
  if (!ruta.startsWith('/') || ruta.startsWith('//')) {
    throw new ApiError('La ruta del servicio no es válida.', 0);
  }

  if (config.mode === 'LOCAL' || config.mode === 'DIRECT') {
    const local = config.mode === 'LOCAL';
    const destinos = [
      { prefijo: config.usersPath, base: local ? config.localUsersUrl : config.directUsersUrl, quitar: false },
      { prefijo: config.panelPath, base: local ? config.localPanelUrl : config.directPanelUrl, quitar: false },
      { prefijo: config.citasPath, base: local ? config.localCitasUrl : config.directCitasUrl, quitar: true },
      { prefijo: config.orientacionPath, base: local ? config.localOrientacionUrl : config.directOrientacionUrl, quitar: true },
      { prefijo: config.supportPath, base: local ? config.localSupportUrl : config.directSupportUrl, quitar: true },
    ];
    const destino = destinos.find(({ prefijo }) => ruta.startsWith(`${prefijo}/`));
    const base = destino?.base;
    if (!base) throw new ApiError('La ruta del servicio no es válida.', 0);
    let url: URL;
    try { url = new URL(base); }
    catch { throw new ApiError('La configuración local no es válida.', 0); }
    if ((local ? url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)
      : url.protocol !== 'https:' || !url.hostname.endsWith('.onrender.com'))
        || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new ApiError(local ? 'La configuración local no es válida.' : 'La configuración directa no es válida.', 0);
    }
    return `${url.origin}${destino?.quitar ? ruta.slice(destino.prefijo.length) : ruta}`;
  }

  if (config.mode !== 'APIM') {
    throw new ApiError('VITE_API_MODE debe ser APIM, LOCAL o DIRECT.', 0);
  }
  if (!config.key) {
    throw new ApiError(
      'El servicio aún no está configurado. Solicita al responsable que configure el acceso para el panel.',
      0,
    );
  }

  let base: URL;
  try {
    base = new URL(config.baseUrl);
  } catch {
    throw new ApiError('La configuración de Azure API Management no es válida.', 0);
  }

  if (base.protocol !== 'https:' || !base.hostname.endsWith('.azure-api.net')) {
    throw new ApiError('La configuración de Azure API Management no es válida.', 0);
  }

  return `${config.baseUrl}${ruta}`;
}

/**
 * Construye las cabeceras comunes de una peticion.
 */
function cabeceras(conToken?: string | null): Record<string, string> {
  const cabeceras: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (config.mode === 'APIM') cabeceras['Ocp-Apim-Subscription-Key'] = config.key;

  if (conToken) cabeceras.Authorization = `Bearer ${conToken}`;

  return cabeceras;
}

/**
 * Ejecuta una peticion contra el gateway y devuelve el cuerpo parseado.
 */
async function peticion<T>(
  metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  ruta: string,
  opciones: { cuerpo?: unknown; token?: string | null } = {},
): Promise<T> {
  const url = validarConfiguracion(ruta);

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIMEOUT_MS);

  try {
    const respuesta = await fetch(url, {
      method: metodo,
      headers: cabeceras(opciones.token),
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      signal: controlador.signal,
    });

    if (!respuesta.ok) {
      if (respuesta.status === 401) notificarSesionRechazada();

      throw new ApiError(
        httpError(respuesta.status, respuesta.headers.get('Retry-After')),
        respuesta.status,
      );
    }

    if (respuesta.status === 204) return undefined as T;

    try {
      return (await respuesta.json()) as T;
    } catch {
      throw new ApiError('El servicio devolvió una respuesta inválida.', respuesta.status);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof TypeError) {
      throw new ApiError(
        'No se pudo conectar con el servicio. Revisa tu conexión o consulta al responsable de la plataforma.',
        0,
      );
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('El servicio tardó demasiado en responder. Inténtalo de nuevo.', 0);
    }
    throw error;
  } finally {
    clearTimeout(temporizador);
  }
}

/** Ejecuta una peticion GET. */
export function get<T>(ruta: string, token?: string | null): Promise<T> {
  return peticion<T>('GET', ruta, { token });
}

/** Ejecuta una peticion POST. */
export function post<T>(ruta: string, cuerpo: unknown, token?: string | null): Promise<T> {
  return peticion<T>('POST', ruta, { cuerpo, token });
}

export function patch<T>(ruta: string, cuerpo: unknown, token?: string | null): Promise<T> {
  return peticion<T>('PATCH', ruta, { cuerpo, token });
}

export function eliminar(ruta: string, token?: string | null): Promise<void> {
  return peticion<void>('DELETE', ruta, { token });
}

/**
 * Descarga un archivo binario del servicio.
 */
export async function descargar(ruta: string, token: string): Promise<{ nombre: string; blob: Blob }> {
  const url = validarConfiguracion(ruta);

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIMEOUT_MS);

  try {
    const respuesta = await fetch(url, {
      method: 'GET',
      headers: cabeceras(token),
      signal: controlador.signal,
    });

    if (!respuesta.ok) {
      if (respuesta.status === 401) notificarSesionRechazada();

      throw new ApiError(
        httpError(respuesta.status, respuesta.headers.get('Retry-After')),
        respuesta.status,
      );
    }

    const disposicion = respuesta.headers.get('Content-Disposition') ?? '';
    const coincidencia = /filename="?([^";]+)"?/.exec(disposicion);
    const nombre = coincidencia ? coincidencia[1] : 'informe.csv';

    return { nombre, blob: await respuesta.blob() };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof TypeError) {
      throw new ApiError('No se pudo conectar con el servicio.', 0);
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('El servicio tardó demasiado en responder. Inténtalo de nuevo.', 0);
    }
    throw error;
  } finally {
    clearTimeout(temporizador);
  }
}
