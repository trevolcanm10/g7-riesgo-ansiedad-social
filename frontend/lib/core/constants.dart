import 'dart:io' show Platform;
import 'package:flutter/foundation.dart' show kIsWeb, kReleaseMode;
import 'package:shared_preferences/shared_preferences.dart';
import 'api_gateway_config.dart';

/// Configuración global de la aplicación.
///
/// Centraliza constantes, URLs de API y endpoints.
/// Reemplaza la antigua clase `ApiConfig` siguiendo el principio
/// de que la capa core no debe depender de detalles de implementación.
class AppConstants {
  static const String _configuredMode = String.fromEnvironment('API_MODE');
  static String get apiMode => _configuredMode.isNotEmpty
      ? _configuredMode.toUpperCase()
      : (gateway.enabled ? 'APIM' : 'LOCAL');
  static bool get _useApim {
    if (apiMode == 'APIM' && !gateway.enabled) {
      throw StateError('APIM_BASE_URL no está configurada.');
    }
    if (!{'LOCAL', 'DIRECT', 'APIM'}.contains(apiMode)) {
      throw StateError('API_MODE debe ser LOCAL, DIRECT o APIM.');
    }
    return apiMode == 'APIM';
  }

  static String _configuredService(String value, String name) {
    final url = value.trim().replaceAll(RegExp(r'/+$'), '');
    if (apiMode != 'DIRECT') return url;
    final uri = Uri.tryParse(url);
    if (uri == null || uri.scheme != 'https' ||
        !uri.host.endsWith('.onrender.com') || uri.userInfo.isNotEmpty ||
        uri.path.isNotEmpty || uri.hasQuery || uri.hasFragment) {
      throw StateError('$name requiere una URL base HTTPS de Render en modo DIRECT.');
    }
    return url;
  }
  static const String _devProxyBaseUrl = String.fromEnvironment(
    'DEV_PROXY_BASE_URL',
  );
  static String get _webDevProxy => apiMode == 'LOCAL' && !kReleaseMode && kIsWeb
      ? _devProxyBaseUrl.trim().replaceAll(RegExp(r'/+$'), '')
      : '';
  static const gateway = ApiGatewayConfig(
    baseUrl: String.fromEnvironment('APIM_BASE_URL'),
    subscriptionKey: String.fromEnvironment('APIM_SUBSCRIPTION_KEY'),
  );
  // ==========================================
  // CONSTANTES
  // ==========================================
  static const String _defaultPort = '5000';
  static const String _prefsKey = 'api_base_url';

  // ==========================================
  // URL BASE DETECTADA AUTOMÁTICAMENTE
  // ==========================================
  static String _baseUrl = _detectarBaseUrl();
  static bool _inicializado = false;

  /// Inicializa la configuración cargando la URL guardada (si existe)
  static Future<void> init() async {
    if (_inicializado) return;
    final prefs = await SharedPreferences.getInstance();
    final guardada = prefs.getString(_prefsKey);
    if (guardada != null && guardada.isNotEmpty) {
      _baseUrl = guardada;
    }
    _inicializado = true;
  }

  /// Obtiene la URL base actual
  static String get baseUrl => _baseUrl;

  /// Cambia la URL base y la persiste
  static Future<void> setBaseUrl(String nuevaUrl) async {
    // Limpiar la URL: quitar barra al final si la tiene
    _baseUrl = nuevaUrl.replaceAll(RegExp(r'/+$'), '');
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefsKey, _baseUrl);
  }

  /// Restablece la URL base a la detectada automáticamente
  static Future<void> resetBaseUrl() async {
    _baseUrl = _detectarBaseUrl();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefsKey);
  }

  /// URL base para producción (Render)
  static const String _produccionUrl =
      'https://ansiedad-riesgo-ml-app.onrender.com';

  /// Detecta la URL base según la plataforma
  static String _detectarBaseUrl() {
    // En producción (release mode), usar URL de Render
    if (kReleaseMode) {
      return _produccionUrl;
    }

    // En desarrollo web, usar localhost
    if (kIsWeb) {
      return 'http://localhost:$_defaultPort';
    }

    try {
      if (Platform.isAndroid) {
        // En emulador Android, 10.0.2.2 apunta al host local de la máquina
        // En dispositivo físico, se necesita la IP real del servidor
        return 'http://10.0.2.2:$_defaultPort';
      } else if (Platform.isIOS) {
        // En iOS Simulator, localhost funciona directamente
        // En dispositivo físico, se necesita la IP real del servidor
        return 'http://localhost:$_defaultPort';
      } else if (Platform.isMacOS) {
        return 'http://localhost:$_defaultPort';
      } else if (Platform.isWindows) {
        return 'http://localhost:$_defaultPort';
      } else if (Platform.isLinux) {
        return 'http://localhost:$_defaultPort';
      }
    } catch (_) {
      // Si hay algún error al detectar la plataforma, usar localhost
    }

    return 'http://localhost:$_defaultPort';
  }

  // ==========================================
  // ENDPOINTS DE AUTENTICACIÓN
  // ==========================================
  static String get registro => '$_baseUrl/registro';

  /// Permite apuntar el login a Users sin cambiar la URL del registro existente.
  static const String _usersLoginBaseUrl = String.fromEnvironment(
    'USERS_BASE_URL',
  );
  static String get login {
    if (_webDevProxy.isNotEmpty) return '$_webDevProxy/u/users/login';
    if (_usersLoginBaseUrl.trim().isNotEmpty || apiMode == 'DIRECT') {
      return '${_configuredService(_usersLoginBaseUrl, 'USERS_BASE_URL')}/users/login';
    }
    if (_useApim) return gateway.login;
    final base = _usersLoginBaseUrl.isEmpty ? _baseUrl : _usersLoginBaseUrl;
    return '${base.replaceAll(RegExp(r'/+$'), '')}/users/login';
  }

  static String get usersOrigin =>
      login.substring(0, login.length - '/users/login'.length);
  static String get usersMe => '$usersOrigin/users/me';

  static const String _academicAgendaConfiguredUrl = String.fromEnvironment(
    'ACADEMIC_AGENDA_BASE_URL',
  );

  static String get academicAgendaBaseUrl {
    if (_webDevProxy.isNotEmpty) return '$_webDevProxy/agenda';
    final configured = _configuredService(_academicAgendaConfiguredUrl, 'ACADEMIC_AGENDA_BASE_URL');
    if (configured.isNotEmpty) return configured;
    if (_useApim) return gateway.academicAgendaOrigin;
    if (!kReleaseMode) {
      try {
        if (Platform.isAndroid) return 'http://10.0.2.2:5004';
      } catch (_) {
        // Flutter Web does not expose dart:io platform APIs.
      }
      return 'http://localhost:5004';
    }
    throw StateError('ACADEMIC_AGENDA_BASE_URL no está configurada.');
  }

  // ==========================================
  // ENDPOINT DE REGISTRO (MICROSERVICIO USERS)
  // ==========================================
  /// Registro de usuarios en el microservicio Users (POST /users).
  /// La URL base nunca termina en barra (ver [setBaseUrl]), por lo que
  /// el prefijo /users no se duplica.
  static String get registroUsers => _webDevProxy.isNotEmpty
      ? '$_webDevProxy/u/users'
      : _useApim && _usersLoginBaseUrl.trim().isEmpty
      ? gateway.registration
      : '$usersOrigin/users';

  // ==========================================
  // ENDPOINTS DE EVALUACIONES (microservicio RiskEvaluation)
  // ==========================================

  /// Puerto local del microservicio RiskEvaluation.
  static const String _riskEvaluationPort = '3002';

  /// Base URL de RiskEvaluation, independiente de la de Users.
  ///
  /// Se define en tiempo de compilacion con la bandera
  /// --dart-define=RISK_EVALUATION_BASE_URL=https://mi-servicio
  static const String _riskEvaluationBaseUrl = String.fromEnvironment(
    'RISK_EVALUATION_BASE_URL',
  );

  /// Host local de RiskEvaluation segun la plataforma.
  ///
  /// RiskEvaluation no comparte despliegue con Users, por lo que no se reutiliza
  /// [_baseUrl] (que apunta al puerto de Users); solo se toma prestado el host
  /// que corresponde al emulador de cada plataforma.
  static String? _detectarRiskEvaluationHost() {
    try {
      if (Platform.isAndroid) {
        return 'http://10.0.2.2:$_riskEvaluationPort';
      }
      if (Platform.isWindows ||
          Platform.isLinux ||
          Platform.isMacOS ||
          Platform.isIOS) {
        return 'http://localhost:$_riskEvaluationPort';
      }
    } catch (_) {
      // Plataforma sin soporte de dart:io: se exige configuracion explicita.
    }
    if (kIsWeb) {
      return 'http://localhost:$_riskEvaluationPort';
    }
    return null;
  }

  /// Origen del microservicio RiskEvaluation.
  ///
  /// No existe una URL publica de produccion confirmada para este servicio, asi
  /// que sin configuracion explicita se lanza un error en lugar de construir
  /// una URL incorrecta reutilizando el host de Users.
  static String get riskEvaluationOrigin {
    if (_webDevProxy.isNotEmpty) return '$_webDevProxy/re';
    final configurada = _configuredService(_riskEvaluationBaseUrl, 'RISK_EVALUATION_BASE_URL');
    if (configurada.isNotEmpty) return configurada;
    if (_useApim) return '${gateway.origin}/re';
    final detectada = _detectarRiskEvaluationHost();
    if (detectada == null) {
      throw StateError(
        'RISK_EVALUATION_BASE_URL no esta configurada. Compila con '
        '--dart-define=RISK_EVALUATION_BASE_URL=https://tu-servicio',
      );
    }
    return detectada;
  }

  /// Envia la evaluacion a RiskEvaluation: JSON camelCase con JWT.
  static String get evaluar => _webDevProxy.isNotEmpty
      ? '$_webDevProxy/re/risk-evaluations'
      : _useApim
      && _riskEvaluationBaseUrl.isEmpty
      ? gateway.evaluation
      : '$riskEvaluationOrigin/risk-evaluations/';
  static String get historialEvaluaciones => _webDevProxy.isNotEmpty
      ? '$_webDevProxy/re/risk-evaluations/me/history'
      : _useApim
      && _riskEvaluationBaseUrl.isEmpty
      ? '${gateway.evaluation}/me/history'
      : '$riskEvaluationOrigin/risk-evaluations/me/history';

  // ==========================================
  // ENDPOINTS DE CITAS (microservicio Citas, prefijo /c en APIM)
  // ==========================================
  static const String _citasPort = '3004';
  static const String _citasBaseUrl = String.fromEnvironment('CITAS_BASE_URL');

  /// Origen del microservicio Citas. CITAS_BASE_URL manda (util para probar un
  /// Citas local aunque el resto vaya por APIM); si no, con APIM usa `<APIM>/c`;
  /// si tampoco, el host local de la plataforma (puerto 3004).
  static String get citasOrigin {
    if (_webDevProxy.isNotEmpty) return '$_webDevProxy/c';
    final configurada = _configuredService(_citasBaseUrl, 'CITAS_BASE_URL');
    if (configurada.isNotEmpty) return configurada;
    if (_useApim) return gateway.citasOrigin;
    try {
      if (Platform.isAndroid) return 'http://10.0.2.2:$_citasPort';
    } catch (_) {
      // Sin dart:io (web): se usa localhost.
    }
    return 'http://localhost:$_citasPort';
  }

  static String get citasSlots => '$citasOrigin/slots';
  static String get citas => '$citasOrigin/appointments';
  static String get citasMias => '$citasOrigin/appointments/me';
  static String get citasRecordatorios =>
      '$citasOrigin/appointments/me/reminders';
  static String citaCancelar(int id) => '$citasOrigin/appointments/$id/cancel';
  static String citaEstado(int id) => '$citasOrigin/appointments/$id/status';
  static String citaRiesgo(int id) =>
      '$citasOrigin/appointments/$id/no-show-risk';
  static String citaReprogramar(int id) =>
      '$citasOrigin/appointments/$id/reschedule';

  // ==========================================
  // ENDPOINTS DE ORIENTACIÓN (microservicio Orientación, prefijo /o en APIM)
  // ==========================================
  static const String _orientacionPort = '5002';
  static const String _orientacionBaseUrl = String.fromEnvironment(
    'ORIENTACION_BASE_URL',
  );

  /// Origen del microservicio Orientación Confidencial.
  /// ORIENTACION_BASE_URL tiene prioridad; si no, con APIM usa `<APIM>/o`;
  /// si tampoco, usa el host local de la plataforma en el puerto 5002.
  static String get orientacionOrigin {
    if (_webDevProxy.isNotEmpty) return '$_webDevProxy/o';
    final configurada = _configuredService(_orientacionBaseUrl, 'ORIENTACION_BASE_URL');
    if (configurada.isNotEmpty) return configurada;
    if (_useApim) return gateway.orientacionOrigin;
    try {
      if (Platform.isAndroid) return 'http://10.0.2.2:$_orientacionPort';
    } catch (_) {
      // Sin dart:io (web): se usa localhost.
    }
    return 'http://localhost:$_orientacionPort';
  }

  static String get orientacionSolicitudes =>
      '$orientacionOrigin/api/v1/orientacion/solicitudes';
  static String orientacionSolicitudDetalle(int id) =>
      '$orientacionSolicitudes/$id';
  static String orientacionSolicitudAtender(int id) =>
      '$orientacionSolicitudes/$id/atender';
  static String get orientacionMetricasTemas =>
      '$orientacionSolicitudes/metricas/conteo-temas';

  // M5: el prefijo APIM todavía no está definido en este repositorio.
  // En despliegue se configura la URL completa del servicio o del gateway.
  static const String _academicSupportConfiguredUrl = String.fromEnvironment(
    'ACADEMIC_SUPPORT_BASE_URL',
  );

  static String get academicSupportBaseUrl {
    if (_webDevProxy.isNotEmpty) return '$_webDevProxy/support';
    final configured = _configuredService(_academicSupportConfiguredUrl, 'ACADEMIC_SUPPORT_BASE_URL');
    if (configured.isNotEmpty) return configured;
    if (_useApim || kReleaseMode) {
      throw StateError('ACADEMIC_SUPPORT_BASE_URL no está configurada.');
    }
    try {
      if (Platform.isAndroid) return 'http://10.0.2.2:5003';
    } catch (_) {
      // Flutter Web no expone Platform.
    }
    return 'http://localhost:5003';
  }

  // ==========================================
  // ENDPOINTS DE HÁBITOS
  // ==========================================
  static String get habitos => '$_baseUrl/habitos';
  static String get ultimoHabito => '$_baseUrl/habitos/ultimo';

  // ==========================================
  // ENDPOINTS DE ADMIN
  // ==========================================
  static String get adminUsuarios => '$_baseUrl/api/v1/admin/usuarios';
  static String get adminEstadisticas =>
      '$_baseUrl/api/v1/admin/usuarios/estadisticas';

  static String adminUsuarioById(int id) =>
      '$_baseUrl/api/v1/admin/usuarios/$id';
  static String adminCambiarRol(int id) =>
      '$_baseUrl/api/v1/admin/usuarios/$id/rol';
  static String adminEvaluacionById(int id) =>
      '$_baseUrl/api/v1/admin/evaluaciones/$id';

  // ==========================================
  // ENDPOINTS DE MÉDICO
  // ==========================================
  static String get medicoPacientes => '$_baseUrl/api/v1/medico/pacientes';
  static String get medicoEstadisticas =>
      '$_baseUrl/api/v1/medico/estadisticas';
  static String get medicoEvaluacionesRecientes =>
      '$_baseUrl/api/v1/medico/evaluaciones-recientes';
  static String medicoPacienteDetalle(int id) =>
      '$_baseUrl/api/v1/medico/pacientes/$id/detalle';
}
