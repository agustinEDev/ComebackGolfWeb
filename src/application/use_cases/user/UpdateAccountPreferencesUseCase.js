import {
  MAXIMO_DE_LA_ZONA,
  normalizaIdioma,
} from '../../../domain/services/preferenciasDeLaCuenta';

/**
 * Guarda el idioma y/o la zona horaria de la cuenta (API ADR-064; web
 * ADR-018). El idioma va normalizado a `es`/`en`; uno que no lo es no se manda.
 * Sin nada que mandar no se llama a la API.
 */
class UpdateAccountPreferencesUseCase {
  /**
   * @param {Object} deps
   * @param {import('../../../domain/repositories/IUserRepository').default} deps.userRepository
   */
  constructor({ userRepository }) {
    if (!userRepository) throw new Error('userRepository is required');
    this.userRepository = userRepository;
  }

  /**
   * @param {{language?: unknown, timeZone?: unknown}} preferencias
   * @returns {Promise<{language: string|null, timeZone: string|null}|null>}
   *   lo que guarda la cuenta ahora, o null si no había nada que mandar
   */
  async execute({ language, timeZone } = {}) {
    const idioma = normalizaIdioma(language);
    const zona =
      typeof timeZone === 'string' &&
      timeZone !== '' &&
      timeZone.length <= MAXIMO_DE_LA_ZONA
        ? timeZone
        : null;
    if (!idioma && !zona) return null;
    return this.userRepository.updatePreferences({
      ...(idioma ? { language: idioma } : {}),
      ...(zona ? { timeZone: zona } : {}),
    });
  }
}

export default UpdateAccountPreferencesUseCase;
