import { beforeEach, describe, expect, it, vi } from 'vitest';

const respuestaControlada = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  });

describe('cliente HTTP del panel', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_API_MODE', 'APIM');
    vi.stubEnv('VITE_APIM_BASE_URL', 'https://apim-g7-riesgo-ansiedad.azure-api.net');
    vi.stubEnv('VITE_APIM_SUBSCRIPTION_KEY', 'clave-de-prueba');
    vi.stubEnv('VITE_APIM_PANEL_PATH', '/ps/api/panel');
    vi.stubEnv('VITE_APIM_USERS_PATH', '/u/users');
    vi.stubGlobal('fetch', vi.fn());
  });

  it('envía PATCH y DELETE a servicios DIRECT con JWT y sin clave APIM', async () => {
    vi.stubEnv('VITE_API_MODE', 'DIRECT');
    vi.stubEnv('VITE_APIM_SUBSCRIPTION_KEY', '');
    const fetchMock = vi.fn().mockResolvedValueOnce(respuestaControlada({ status: 'CONFIRMADA' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const { patch, eliminar } = await import('./api');
    await patch('/c/appointments/7/status', { status: 'CONFIRMADA' }, 'jwt');
    await eliminar('/academic-support/resources/3', 'jwt');
    expect(fetchMock.mock.calls[0][0]).toBe('https://g7-riesgo-ansiedad-citas.onrender.com/appointments/7/status');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer jwt');
    expect(fetchMock.mock.calls[0][1].headers['Ocp-Apim-Subscription-Key']).toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe('https://g7-academic-support.onrender.com/resources/3');
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
  });

  it('envia la clave de suscripcion y el token a la peticion', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaControlada({ total_atenciones: 3 }));
    vi.stubGlobal('fetch', fetchMock);

    const { get } = await import('./api');
    await get('/ps/api/panel/estadisticas', 'token-jwt');

    const [url, opciones] = fetchMock.mock.calls[0];
    expect(url).toBe('https://apim-g7-riesgo-ansiedad.azure-api.net/ps/api/panel/estadisticas');
    expect(opciones.headers['Ocp-Apim-Subscription-Key']).toBe('clave-de-prueba');
    expect(opciones.headers.Authorization).toBe('Bearer token-jwt');
  });

  it('usa /as en APIM para Apoyo con JWT y clave de suscripción', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaControlada({ items: [], pagination: { total: 0 } }));
    vi.stubGlobal('fetch', fetchMock);
    const { config } = await import('../config');
    const { get } = await import('./api');
    await get(`${config.supportPath}/resources`, 'jwt');
    expect(fetchMock.mock.calls[0][0]).toBe('https://apim-g7-riesgo-ansiedad.azure-api.net/as/resources');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer jwt');
    expect(fetchMock.mock.calls[0][1].headers['Ocp-Apim-Subscription-Key']).toBe('clave-de-prueba');
  });

  it('configura los ocho prefijos APIM y envia la clave al gateway', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(respuestaControlada({ ok: true })));
    vi.stubGlobal('fetch', fetchMock);
    const { config } = await import('../config');
    const { get } = await import('./api');
    const rutas = [config.usersPath, config.riskEvaluationPath, config.predictionPath,
      config.citasPath, config.agendaPath, config.panelPath, config.supportPath,
      config.orientacionPath];
    expect(rutas).toEqual(['/u/users', '/re', '/p', '/c', '/agenda', '/ps/api/panel', '/as', '/o']);
    for (const ruta of rutas) await get(`${ruta}/health`);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(
      rutas.map(ruta => `https://apim-g7-riesgo-ansiedad.azure-api.net${ruta}/health`),
    );
    for (const [, options] of fetchMock.mock.calls) {
      expect(options.headers['Ocp-Apim-Subscription-Key']).toBe('clave-de-prueba');
    }
  });

  it('en LOCAL dirige Users y Panel a sus puertos sin enviar la clave APIM', async () => {
    vi.stubEnv('VITE_API_MODE', 'LOCAL');
    vi.stubEnv('VITE_LOCAL_USERS_URL', 'http://localhost:5000');
    vi.stubEnv('VITE_LOCAL_PANEL_URL', 'http://localhost:5005');
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(respuestaControlada({ ok: true })));
    vi.stubGlobal('fetch', fetchMock);

    const { get } = await import('./api');
    await get('/users/me', 'jwt');
    await get('/api/panel/estadisticas', 'jwt');

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'http://localhost:5000/users/me',
      'http://localhost:5005/api/panel/estadisticas',
    ]);
    for (const [, options] of fetchMock.mock.calls) {
      expect(options.headers['Ocp-Apim-Subscription-Key']).toBeUndefined();
      expect(options.headers.Authorization).toBe('Bearer jwt');
    }
  });

  it('en DIRECT dirige Users y Panel a Render HTTPS sin clave APIM', async () => {
    vi.stubEnv('VITE_API_MODE', 'DIRECT');
    vi.stubEnv('VITE_DIRECT_USERS_URL', 'https://users-example.onrender.com');
    vi.stubEnv('VITE_DIRECT_PANEL_URL', 'https://panel-example.onrender.com');
    vi.stubEnv('VITE_APIM_SUBSCRIPTION_KEY', '');
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(respuestaControlada({ ok: true })));
    vi.stubGlobal('fetch', fetchMock);
    const { get } = await import('./api');
    await get('/users/me', 'jwt');
    await get('/api/panel/estadisticas', 'jwt');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://users-example.onrender.com/users/me',
      'https://panel-example.onrender.com/api/panel/estadisticas',
    ]);
    for (const [, options] of fetchMock.mock.calls) {
      expect(options.headers['Ocp-Apim-Subscription-Key']).toBeUndefined();
      expect(options.headers.Authorization).toBe('Bearer jwt');
    }
  });

  it('en DIRECT rechaza HTTP y URL con credenciales antes de enviar JWT', async () => {
    vi.stubEnv('VITE_API_MODE', 'DIRECT');
    vi.stubEnv('VITE_DIRECT_PANEL_URL', 'http://panel-example.onrender.com');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { get } = await import('./api');
    await expect(get('/api/panel/estadisticas', 'jwt')).rejects.toThrow(/directa no es válida/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rechaza una URL local externa antes de enviar el JWT', async () => {
    vi.stubEnv('VITE_API_MODE', 'LOCAL');
    vi.stubEnv('VITE_LOCAL_PANEL_URL', 'https://example.com');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { get } = await import('./api');
    await expect(get('/api/panel/estadisticas', 'jwt')).rejects.toThrow(/local no es válida/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rechaza un host que no sea HTTPS de azure-api.net sin llamar a fetch', async () => {
    vi.stubEnv('VITE_APIM_BASE_URL', 'https://otro-dominio.net');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { get } = await import('./api');
    await expect(get('/ps/api/panel/estadisticas')).rejects.toThrow(/no es válida/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rechaza una configuracion http sin llamar a fetch', async () => {
    vi.stubEnv('VITE_APIM_BASE_URL', 'http://apim-g7-riesgo-ansiedad.azure-api.net');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { get } = await import('./api');
    await expect(get('/ps/api/panel/estadisticas')).rejects.toThrow(/no es válida/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('informa cuando falta la clave de suscripcion', async () => {
    vi.stubEnv('VITE_APIM_SUBSCRIPTION_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { get } = await import('./api');
    await expect(get('/ps/api/panel/estadisticas')).rejects.toThrow(/no está configurado/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('traduce un 403 a un mensaje de permisos', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'sin permiso' }), { status: 403 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { get } = await import('./api');
    await expect(get('/ps/api/panel/estadisticas')).rejects.toThrow(/permiso/i);
  });

  it('traduce un 401 a un mensaje de sesion', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'sin token' }), { status: 401 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { get } = await import('./api');
    await expect(get('/ps/api/panel/estadisticas')).rejects.toThrow(/sesión/i);
  });

  it('avisa al manejador de sesion cuando la respuesta es 401', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'sin token' }), { status: 401 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { get, registrarManejadorDeSesion } = await import('./api');
    const manejador = vi.fn();
    registrarManejadorDeSesion(manejador);

    await expect(get('/ps/api/panel/estadisticas', 'jwt')).rejects.toThrow(/sesión/i);

    expect(manejador).toHaveBeenCalledTimes(1);

    registrarManejadorDeSesion(null);
  });

  it('no cierra la sesion ante otros errores', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'sin permiso' }), { status: 403 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { get, registrarManejadorDeSesion } = await import('./api');
    const manejador = vi.fn();
    registrarManejadorDeSesion(manejador);

    await expect(get('/ps/api/panel/estadisticas', 'jwt')).rejects.toThrow(/permiso/i);

    expect(manejador).not.toHaveBeenCalled();
  });

  it('espera sesenta segundos antes de abandonar una peticion', async () => {
    const { TIMEOUT_MS } = await import('./api');

    expect(TIMEOUT_MS).toBe(60000);
  });
});

describe('servicios del panel', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_API_MODE', 'APIM');
    vi.stubEnv('VITE_APIM_BASE_URL', 'https://apim-g7-riesgo-ansiedad.azure-api.net');
    vi.stubEnv('VITE_APIM_SUBSCRIPTION_KEY', 'clave-de-prueba');
    vi.stubEnv('VITE_APIM_PANEL_PATH', '/ps/api/panel');
    vi.stubEnv('VITE_APIM_USERS_PATH', '/u/users');
    vi.stubGlobal('fetch', vi.fn());
  });

  it('usa POST /users/login en LOCAL sin clave APIM', async () => {
    vi.stubEnv('VITE_API_MODE', 'LOCAL');
    const fetchMock = vi.fn().mockResolvedValue(respuestaControlada({
      accessToken: 'jwt',
      user: { id: 3, names: 'Ana', surnames: 'Perez', role: 'PERSONAL_UNAYOE' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { iniciarSesion } = await import('./panel');
    await iniciarSesion('ana@una.edu.pe', 'clave');
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:5000/users/login');
    expect(fetchMock.mock.calls[0][1].headers['Ocp-Apim-Subscription-Key']).toBeUndefined();
  });

  it('rechaza un inicio de sesion sin token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaControlada({ message: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);

    const { iniciarSesion } = await import('./panel');
    await expect(iniciarSesion('persona@una.edu.pe', 'clave')).rejects.toThrow(/token/i);
  });

  it('usa por defecto la ruta de usuarios confirmada por el equipo (/u/users)', async () => {
    vi.stubEnv('VITE_APIM_USERS_PATH', '');
    const fetchMock = vi.fn().mockResolvedValue(
      respuestaControlada({
        message: 'ok',
        accessToken: 'jwt',
        user: { id: 3, names: 'Ana', surnames: 'Perez', role: 'PERSONAL_UNAYOE' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { iniciarSesion } = await import('./panel');
    await iniciarSesion('ana@una.edu.pe', 'clave');

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://apim-g7-riesgo-ansiedad.azure-api.net/u/users/login',
    );
  });

  it('rechaza el inicio de sesion de un rol no institucional', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      respuestaControlada({
        message: 'ok',
        accessToken: 'jwt',
        user: { id: 7, names: 'Luis', surnames: 'Ramos', role: 'ESTUDIANTE' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { iniciarSesion } = await import('./panel');
    await expect(iniciarSesion('estudiante@una.edu.pe', 'clave')).rejects.toThrow(/acceso/i);
  });

  it('devuelve el token y el usuario en un inicio de sesion valido', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      respuestaControlada({
        message: 'ok',
        accessToken: 'jwt',
        user: { id: 3, names: 'Ana', surnames: 'Perez', role: 'PERSONAL_UNAYOE' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { iniciarSesion } = await import('./panel');
    const resultado = await iniciarSesion('ana@una.edu.pe', 'clave');

    expect(resultado.token).toBe('jwt');
    expect(resultado.usuario.role).toBe('PERSONAL_UNAYOE');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://apim-g7-riesgo-ansiedad.azure-api.net/u/users/login',
    );
  });

  it('rechaza una respuesta de estadisticas con forma invalida', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaControlada({ unexpected: true }));
    vi.stubGlobal('fetch', fetchMock);

    const { obtenerEstadisticas } = await import('./panel');
    await expect(obtenerEstadisticas(null, 'jwt')).rejects.toThrow(/inválidas/i);
  });

  it('rechaza una atencion sin identificador', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaControlada({ unexpected: true }));
    vi.stubGlobal('fetch', fetchMock);

    const { registrarAtencion } = await import('./panel');
    await expect(
      registrarAtencion(
        { estudiante_codigo: '20260001', modalidad: 'presencial', tipo: 'orientacion' },
        'jwt',
      ),
    ).rejects.toThrow(/respuesta inválida/i);
  });

  it('rechaza un listado con forma invalida', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaControlada({ total: 'muchos' }));
    vi.stubGlobal('fetch', fetchMock);

    const { obtenerAtenciones } = await import('./panel');
    await expect(obtenerAtenciones({}, 'jwt')).rejects.toThrow(/inválido/i);
  });
});
