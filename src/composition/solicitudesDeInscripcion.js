import ApiEnrollmentRequestRepository from '../infrastructure/repositories/ApiEnrollmentRequestRepository';
import CancelEnrollmentRequestUseCase from '../application/use_cases/enrollment/CancelEnrollmentRequestUseCase';

/**
 * Retirar una solicitud desde la tarjeta reducida de «Mis competiciones» (API,
 * 12 dic 2026). Aparte de la composition root del arranque, como `./barras`:
 * solo la importa esa tarjeta, que va con la pantalla (diferida), y no pesa
 * en el arranque (#374).
 */
export const cancelEnrollmentRequestUseCase =
  new CancelEnrollmentRequestUseCase({
    enrollmentRequestRepository: new ApiEnrollmentRequestRepository(),
  });
