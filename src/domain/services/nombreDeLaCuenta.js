/**
 * Si a la cuenta le falta el nombre o los apellidos (ADR-016): Apple solo da el
 * nombre la primera vez, y a veces ni eso. Entonces se pide al completar el perfil
 * y no se deja pasar de ahí (`ProtectedRoute`).
 *
 * Solo si el campo viene y está vacío: un backend que no lo mande no bloquea a
 * nadie. Vale para el DTO del backend (`first_name`) y para la entidad
 * (`firstName`).
 *
 * @param {Object|null|undefined} cuenta
 * @returns {boolean}
 */
export const faltaElNombre = (cuenta) => {
  if (!cuenta) return false;
  return [
    ['first_name', 'firstName'],
    ['last_name', 'lastName'],
  ].some(([delBackend, deLaEntidad]) => {
    const clave = Object.hasOwn(cuenta, delBackend)
      ? delBackend
      : Object.hasOwn(cuenta, deLaEntidad)
        ? deLaEntidad
        : null;
    return clave !== null && !String(cuenta[clave] ?? '').trim();
  });
};
