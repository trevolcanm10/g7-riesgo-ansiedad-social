import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../core/app_colors.dart';
import '../../../domain/entities/usuario.dart';
import '../../viewmodels/auth_viewmodel.dart';

class EditarPerfilScreen extends StatefulWidget {
  final Usuario usuario;
  const EditarPerfilScreen({super.key, required this.usuario});

  @override
  State<EditarPerfilScreen> createState() => _EditarPerfilScreenState();
}

class _EditarPerfilScreenState extends State<EditarPerfilScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nombres;
  late final TextEditingController _apellidos;
  late final TextEditingController _codigo;
  late final TextEditingController _escuela;
  late final TextEditingController _ciclo;

  @override
  void initState() {
    super.initState();
    final user = widget.usuario;
    _nombres = TextEditingController(text: user.nombres);
    _apellidos = TextEditingController(text: user.apellidos);
    _codigo = TextEditingController(text: user.codigo);
    _escuela = TextEditingController(text: user.escuela);
    _ciclo = TextEditingController(text: '${user.ciclo}');
  }

  @override
  void dispose() {
    _nombres.dispose();
    _apellidos.dispose();
    _codigo.dispose();
    _escuela.dispose();
    _ciclo.dispose();
    super.dispose();
  }

  String? _required(String? value) => value == null || value.trim().isEmpty
      ? 'Este campo es obligatorio.'
      : null;

  String? _validarCiclo(String? value) {
    final cycle = int.tryParse(value?.trim() ?? '');
    return cycle == null || cycle < 1 || cycle > 12
        ? 'Ingresa un ciclo entero entre 1 y 12.'
        : null;
  }

  Future<void> _guardar() async {
    if (!_formKey.currentState!.validate()) return;
    final auth = context.read<AuthViewModel>();
    final saved = await auth.actualizarPerfil(
      nombres: _nombres.text,
      apellidos: _apellidos.text,
      codigo: _codigo.text,
      escuela: _escuela.text,
      ciclo: int.parse(_ciclo.text.trim()),
    );
    if (!mounted) return;
    if (saved) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final colors = AppColors.of(context);
    final auth = context.watch<AuthViewModel>();
    return Scaffold(
      backgroundColor: colors.background,
      appBar: AppBar(title: const Text('Editar perfil')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: Form(
              key: _formKey,
              child: ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  Text(
                    'Datos personales',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Actualiza tus datos académicos y personales.',
                    style: TextStyle(color: colors.textSecondary),
                  ),
                  const SizedBox(height: 24),
                  _field('Nombres', _nombres, _required),
                  _field('Apellidos', _apellidos, _required),
                  _field('Código', _codigo, _required),
                  _field('Escuela', _escuela, _required),
                  _field(
                    'Ciclo',
                    _ciclo,
                    _validarCiclo,
                    keyboardType: TextInputType.number,
                  ),
                  if (auth.profileError != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      auth.profileError!,
                      style: TextStyle(color: colors.danger),
                    ),
                  ],
                  const SizedBox(height: 24),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: auth.isUpdatingProfile
                              ? null
                              : () => Navigator.pop(context),
                          child: const Text('Cancelar'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: FilledButton(
                          onPressed: auth.isUpdatingProfile ? null : _guardar,
                          child: auth.isUpdatingProfile
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Text('Guardar'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _field(
    String label,
    TextEditingController controller,
    String? Function(String?) validator, {
    TextInputType? keyboardType,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextFormField(
      controller: controller,
      keyboardType: keyboardType,
      textInputAction: TextInputAction.next,
      decoration: InputDecoration(
        labelText: label,
        border: const OutlineInputBorder(),
      ),
      validator: validator,
    ),
  );
}
