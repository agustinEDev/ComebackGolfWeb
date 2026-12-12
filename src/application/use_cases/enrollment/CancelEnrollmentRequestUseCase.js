/**
 * Retirar mi solicitud de inscripción en un torneo (la tarjeta reducida de un
 * privado, API 12 dic 2026). Los errores llegan tal cual los da la API.
 */
class CancelEnrollmentRequestUseCase {
  #enrollmentRequestRepository;

  /** @param {{enrollmentRequestRepository?: Object}} [dependencias] */
  constructor({ enrollmentRequestRepository } = {}) {
    if (!enrollmentRequestRepository) {
      throw new Error(
        'CancelEnrollmentRequestUseCase requires enrollmentRequestRepository',
      );
    }
    this.#enrollmentRequestRepository = enrollmentRequestRepository;
  }

  /** @param {string} enrollmentId */
  async execute(enrollmentId) {
    if (!enrollmentId || typeof enrollmentId !== 'string') {
      throw new Error('enrollmentId is required');
    }
    await this.#enrollmentRequestRepository.cancel(enrollmentId);
  }
}

export default CancelEnrollmentRequestUseCase;
