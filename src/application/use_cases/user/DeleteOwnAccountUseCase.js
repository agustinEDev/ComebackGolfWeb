import { CODIGO_DE_BORRADO } from '../../../domain/value_objects/AccountDeletionResult';

/**
 * Elimina la cuenta propia (1 dic 2026), con la contraseña o, si la cuenta no
 * tiene (solo Google), con el código que llegó por correo. Una de las dos: el
 * backend no acepta las dos a la vez.
 *
 * Lo que pasa después lo decide el backend: se borra entera si nadie depende de
 * su actividad, o se desactiva al momento y el resto se suprime en un mes.
 */
class DeleteOwnAccountUseCase {
  /**
   * @param {Object} deps
   * @param {import('../../../domain/repositories/IUserRepository').default} deps.userRepository
   */
  constructor({ userRepository }) {
    if (!userRepository) {
      throw new Error('userRepository is required');
    }
    this.userRepository = userRepository;
  }

  /**
   * @param {{password?: string, code?: string}} credencial
   * @returns {Promise<'deleted'|'deactivated'>}
   */
  async execute({ password, code } = {}) {
    const conContrasena = typeof password === 'string' && password !== '';
    const codigo = typeof code === 'string' ? code.trim() : '';
    const conCodigo = codigo !== '';

    if (conContrasena === conCodigo) {
      throw new Error('Either the password or the code is required');
    }
    if (conCodigo && !CODIGO_DE_BORRADO.test(codigo)) {
      throw new Error('The code must have 6 digits');
    }

    // La contraseña tal cual: un espacio puede ser parte de ella
    return this.userRepository.deleteOwnAccount(
      conContrasena ? { password } : { code: codigo },
    );
  }
}

export default DeleteOwnAccountUseCase;
