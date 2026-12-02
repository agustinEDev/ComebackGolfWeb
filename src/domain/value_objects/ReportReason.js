/**
 * Por qué se denuncia a un jugador desde su perfil (1 dic 2026).
 *
 * Los valores son los del backend (`POST /users/{id}/report`).
 *
 * @readonly
 * @enum {string}
 */
export const ReportReason = Object.freeze({
  INAPPROPRIATE_PHOTO: 'INAPPROPRIATE_PHOTO',
  OFFENSIVE_NAME: 'OFFENSIVE_NAME',
  IMPERSONATION: 'IMPERSONATION',
  HARASSMENT: 'HARASSMENT',
  OTHER: 'OTHER',
});

/** Lo más que se puede escribir al denunciar, como en el backend. */
export const MAX_DETALLES_DE_LA_DENUNCIA = 500;
