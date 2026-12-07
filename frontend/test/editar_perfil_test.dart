import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:ansiedad_ml_app/core/app_colors.dart';
import 'package:ansiedad_ml_app/core/constants.dart';
import 'package:ansiedad_ml_app/data/datasources/remote/api_service.dart';
import 'package:ansiedad_ml_app/data/datasources/remote/auth_remote_datasource.dart';
import 'package:ansiedad_ml_app/data/repositories/auth_repository_impl.dart';
import 'package:ansiedad_ml_app/domain/usecases/actualizar_perfil_usecase.dart';
import 'package:ansiedad_ml_app/domain/usecases/login_usecase.dart';
import 'package:ansiedad_ml_app/domain/usecases/logout_usecase.dart';
import 'package:ansiedad_ml_app/domain/usecases/register_usecase.dart';
import 'package:ansiedad_ml_app/presentation/pages/perfil/editar_perfil_screen.dart';
import 'package:ansiedad_ml_app/presentation/viewmodels/auth_viewmodel.dart';
import 'fake_session_store.dart';

final _user = <String, dynamic>{
  'id': 42,
  'names': 'Ana',
  'surnames': 'Pérez',
  'code': '001',
  'email': 'ana@example.com',
  'school': 'Sistemas',
  'cycle': 9,
  'createdAt': '2026-10-10T12:00:00Z',
};

String _token(String role) =>
    'header.${base64Url.encode(utf8.encode(jsonEncode({'role': role})))}.signature';

class _Api extends ApiService {
  _Api({this.role = 'ESTUDIANTE'});
  final String role;
  Map<String, dynamic> response = Map.of(_user);
  String? patchUrl;
  Map<String, dynamic>? patchBody;
  int? expected;
  Object? failure;

  @override
  Future<Map<String, dynamic>> post(
    String url, {
    Map<String, dynamic>? body,
    bool withAuth = true,
    int? expectedStatus,
  }) async => {'accessToken': _token(role), 'user': Map.of(_user)};

  @override
  Future<Map<String, dynamic>> patch(
    String url, {
    Map<String, dynamic>? body,
    int? expectedStatus,
  }) async {
    patchUrl = url;
    patchBody = body;
    expected = expectedStatus;
    if (failure != null) throw failure!;
    return response;
  }
}

Future<AuthViewModel> _login(_Api api) async {
  final repo = AuthRepositoryImpl(
    AuthRemoteDataSource(api),
    FakeSessionStore(),
  );
  final vm = AuthViewModel(
    LoginUseCase(repo),
    RegisterUseCase(repo),
    LogoutUseCase(repo),
    null,
    ActualizarPerfilUseCase(repo),
  );
  expect(await vm.login('ana@example.com', 'test'), isTrue);
  return vm;
}

void main() {
  test('personal UNAYOE no puede invocar PATCH de perfil', () async {
    final api = _Api(role: 'PERSONAL_UNAYOE');
    final vm = await _login(api);
    expect(vm.puedeEditarPerfil, isFalse);
    expect(
      await vm.actualizarPerfil(
        nombres: 'Ana',
        apellidos: 'Perez',
        codigo: '001',
        escuela: 'Sistemas',
        ciclo: 9,
      ),
      isFalse,
    );
    expect(api.patchUrl, isNull);
    vm.dispose();
  });

  test('cliente PATCH adjunta Bearer y acepta únicamente HTTP 200', () async {
    final api = ApiService()..setToken('jwt-de-prueba');
    var status = 201;
    await http.runWithClient(
      () async {
        await expectLater(
          api.patch(
            'http://localhost/users/me',
            body: {'names': 'Ana'},
            expectedStatus: 200,
          ),
          throwsFormatException,
        );
        status = 200;
        final result = await api.patch(
          'http://localhost/users/me',
          body: {'names': 'Ana'},
          expectedStatus: 200,
        );
        expect(result['names'], 'Ana');
      },
      () => MockClient((request) async {
        expect(request.method, 'PATCH');
        expect(request.url.path, '/users/me');
        expect(request.headers['Authorization'], 'Bearer jwt-de-prueba');
        expect(jsonDecode(request.body), {'names': 'Ana'});
        return http.Response(jsonEncode(_user), status);
      }),
    );
  });

  test(
    'PATCH /users/me usa solo los cinco campos y refresca sesión tras respuesta válida',
    () async {
      final api = _Api();
      final vm = await _login(api);
      api.response = {..._user, 'names': 'Ana María', 'cycle': 10};
      expect(
        await vm.actualizarPerfil(
          nombres: ' Ana María ',
          apellidos: 'Pérez',
          codigo: '001',
          escuela: 'Sistemas',
          ciclo: 10,
        ),
        isTrue,
      );
      expect(api.patchUrl, AppConstants.usersMe);
      expect(api.expected, 200);
      expect(api.patchBody, {
        'names': 'Ana María',
        'surnames': 'Pérez',
        'code': '001',
        'school': 'Sistemas',
        'cycle': 10,
      });
      expect(vm.usuario!.nombres, 'Ana María');
      expect(vm.usuario!.ciclo, 10);
      vm.dispose();
    },
  );

  test('un error PATCH conserva el usuario de la sesión', () async {
    final api = _Api();
    final vm = await _login(api);
    api.failure = StateError('fallo de prueba');
    expect(
      await vm.actualizarPerfil(
        nombres: 'Cambio',
        apellidos: 'Pérez',
        codigo: '001',
        escuela: 'Sistemas',
        ciclo: 9,
      ),
      isFalse,
    );
    expect(vm.usuario!.nombres, 'Ana');
    expect(vm.profileError, isNotNull);
    vm.dispose();
  });

  testWidgets('formulario precargado valida ciclo sin PATCH', (tester) async {
    final api = _Api();
    final vm = await _login(api);
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: vm,
        child: MaterialApp(
          theme: ThemeData(extensions: const [AppColors.light]),
          home: EditarPerfilScreen(usuario: vm.usuario!),
        ),
      ),
    );
    expect(find.text('Ana'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextFormField, 'Ciclo'), '13');
    await tester.tap(find.text('Guardar'));
    await tester.pump();
    expect(find.textContaining('entre 1 y 12'), findsOneWidget);
    expect(api.patchUrl, isNull);
    await tester.pumpWidget(const SizedBox());
    vm.dispose();
  });
}
