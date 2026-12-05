/**
 * Los avisos del móvil desde la web (API ADR-063; web ADR-018): guardar y
 * quitar el token del dispositivo de la sesión, y el número del icono.
 */

const PLATAFORMAS = new Set(['IOS', 'ANDROID']);
const ENTORNOS = new Set(['production', 'sandbox']);
const MAXIMO_DEL_TOKEN = 1024;

/** @typedef {import('../../../domain/repositories/IUserRepository').default} IUserRepository */

const conRepositorio = (userRepository) => {
  if (!userRepository) throw new Error('userRepository is required');
  return userRepository;
};

export class RegisterPushTokenUseCase {
  /** @param {{userRepository: IUserRepository}} deps */
  constructor({ userRepository }) {
    this.userRepository = conRepositorio(userRepository);
  }

  /**
   * @param {{platform?: string, token?: string, apnsEnvironment?: string|null}} [datos]
   * @returns {Promise<void>}
   */
  async execute({ platform, token, apnsEnvironment = null } = {}) {
    if (!PLATAFORMAS.has(platform)) throw new Error('Invalid push platform');
    if (
      typeof token !== 'string' ||
      token.length === 0 ||
      token.length > MAXIMO_DEL_TOKEN
    )
      throw new Error('Invalid push token');
    // El entorno de APNs solo es de iOS; uno desconocido no se manda
    const entorno =
      platform === 'IOS' && ENTORNOS.has(apnsEnvironment)
        ? apnsEnvironment
        : null;
    await this.userRepository.registerPushToken({
      platform: /** @type {'IOS'|'ANDROID'} */ (platform),
      token,
      apnsEnvironment: /** @type {'production'|'sandbox'|null} */ (entorno),
    });
  }
}

export class DeletePushTokenUseCase {
  /** @param {{userRepository: IUserRepository}} deps */
  constructor({ userRepository }) {
    this.userRepository = conRepositorio(userRepository);
  }

  /** @returns {Promise<void>} */
  async execute() {
    await this.userRepository.deletePushToken();
  }
}

export class GetAppBadgeUseCase {
  /** @param {{userRepository: IUserRepository}} deps */
  constructor({ userRepository }) {
    this.userRepository = conRepositorio(userRepository);
  }

  /** @returns {Promise<number>} de 0 a 99 */
  async execute() {
    return this.userRepository.getBadge();
  }
}
