/**
 * Lo que esta carga de página sabe del idioma y la zona de la cuenta (web
 * ADR-018), para aplicar las reglas UNA vez por cuenta y por carga y no
 * volver a mandar lo que ya se mandó (una zona que la API rechaza con 422 no
 * se reintenta en bucle).
 *
 * Vive aquí, sin React, porque lo olvidan todos los cierres de sesión por el
 * registro de limpiezas de `composition/limpiezaAlCerrarLaSesion`: quien entra
 * después, aunque sea la misma cuenta, vuelve a pasar por las reglas.
 */

/**
 * El idioma y la zona del usuario de la sesión, que guarda lo que dice el
 * backend (`language`, `time_zone`; API ADR-064). Un solo sitio que conoce
 * esos nombres. `conLosCampos` es false con una API anterior a los campos o
 * con la copia del dispositivo (que no los trae).
 * @param {unknown} usuario
 * @returns {{conLosCampos: boolean, idioma: unknown, zona: unknown}}
 */
export const preferenciasDelUsuario = (usuario) => {
  const conLosCampos =
    usuario !== null && typeof usuario === 'object' && 'language' in usuario;
  return {
    conLosCampos,
    idioma: conLosCampos ? (usuario.language ?? null) : null,
    zona: conLosCampos ? (usuario.time_zone ?? null) : null,
  };
};

/** @type {{cuenta: string, idioma: string|null, zona: string|null}|null} */
let conocidas = null;

/** @returns {{cuenta: string, idioma: string|null, zona: string|null}|null} */
export const preferenciasConocidas = () => conocidas;

/**
 * @param {{cuenta: string, idioma: string|null, zona: string|null}} valor
 */
export const conocePreferencias = (valor) => {
  conocidas = { ...valor };
};

/**
 * Cambia lo sabido de la cuenta, solo si sigue siendo la misma.
 * @param {string} cuenta
 * @param {{idioma?: string|null, zona?: string|null}} cambios
 */
export const corrigePreferencias = (cuenta, cambios) => {
  if (conocidas?.cuenta !== cuenta) return;
  conocidas = { ...conocidas, ...cambios };
};

export const olvidaLasPreferencias = () => {
  conocidas = null;
};
