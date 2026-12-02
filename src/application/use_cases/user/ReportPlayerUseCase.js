import {
  ReportReason,
  MAX_DETALLES_DE_LA_DENUNCIA,
} from '../../../domain/value_objects/ReportReason';

/** @type {string[]} */
const MOTIVOS = Object.values(ReportReason);

/**
 * Denuncia a otro jugador desde su perfil (1 dic 2026). La revisa el titular;
 * al denunciado no se le avisa.
 */
class ReportPlayerUseCase {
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
   * @param {string} userId A quién se denuncia
   * @param {{reason: string, details?: string|null}} denuncia
   * @returns {Promise<void>}
   */
  async execute(userId, { reason, details = null } = { reason: null }) {
    if (!userId) {
      throw new Error('userId is required');
    }
    if (!MOTIVOS.includes(reason)) {
      throw new Error('Unknown report reason');
    }
    const texto = typeof details === 'string' ? details.trim() : '';
    if (texto.length > MAX_DETALLES_DE_LA_DENUNCIA) {
      throw new Error('Report details are too long');
    }

    await this.userRepository.reportUser(userId, {
      reason,
      details: texto || null,
    });
  }
}

export default ReportPlayerUseCase;
