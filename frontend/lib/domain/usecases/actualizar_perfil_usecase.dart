import '../entities/usuario.dart';
import '../repositories/auth_repository.dart';

class ActualizarPerfilUseCase {
  final AuthRepository _repository;
  const ActualizarPerfilUseCase(this._repository);

  Future<Usuario> call({
    required String nombres,
    required String apellidos,
    required String codigo,
    required String escuela,
    required int ciclo,
  }) => _repository.actualizarPerfil(
    nombres: nombres,
    apellidos: apellidos,
    codigo: codigo,
    escuela: escuela,
    ciclo: ciclo,
  );
}
