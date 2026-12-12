/**
 * La solicitud de inscripción de quien mira, fuera de la ficha: la tarjeta
 * reducida de un privado en «Mis competiciones» (API, 12 dic 2026), donde la
 * ficha no se puede abrir.
 */
class IEnrollmentRequestRepository {
  /**
   * Retirar la solicitud (`POST /enrollments/{id}/cancel`).
   * @param {string} enrollmentId
   * @returns {Promise<void>}
   */
  async cancel(enrollmentId) {
    throw new Error('Method not implemented: cancel');
  }
}

export default IEnrollmentRequestRepository;
