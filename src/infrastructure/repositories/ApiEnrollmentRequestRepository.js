import IEnrollmentRequestRepository from '../../domain/repositories/IEnrollmentRequestRepository';
import apiRequest from '../http/api.js';
import { segmento } from '../http/api';

/**
 * Retirar una solicitud de inscripción, por `apiRequest`. Aparte de
 * `ApiEnrollmentRepository` para no pesar en el arranque (#374): solo lo usa
 * la tarjeta reducida de «Mis competiciones».
 *
 * - POST /api/v1/enrollments/{id}/cancel
 */
class ApiEnrollmentRequestRepository extends IEnrollmentRequestRepository {
  async cancel(enrollmentId) {
    await apiRequest(`/api/v1/enrollments/${segmento(enrollmentId)}/cancel`, {
      method: 'POST',
    });
  }
}

export default ApiEnrollmentRequestRepository;
