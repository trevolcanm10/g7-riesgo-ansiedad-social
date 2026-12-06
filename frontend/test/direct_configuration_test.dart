import 'package:flutter_test/flutter_test.dart';
import 'package:ansiedad_ml_app/core/constants.dart';

void main() {
  test('DIRECT usa los orígenes Render sin anteponer rutas APIM', () {
    expect(AppConstants.apiMode, 'DIRECT');
    expect(AppConstants.login, 'https://users-example.onrender.com/users/login');
    expect(AppConstants.registroUsers, 'https://users-example.onrender.com/users');
    expect(AppConstants.evaluar, 'https://risk-example.onrender.com/risk-evaluations/');
    expect(AppConstants.academicAgendaBaseUrl, 'https://agenda-example.onrender.com');
    expect(AppConstants.citasOrigin, 'https://citas-example.onrender.com');
    expect(AppConstants.orientacionOrigin, 'https://orientacion-example.onrender.com');
    expect(AppConstants.academicSupportBaseUrl, 'https://support-example.onrender.com');
    expect(AppConstants.gateway.headersFor(AppConstants.login), isEmpty);
  }, skip: AppConstants.apiMode != 'DIRECT');
}
