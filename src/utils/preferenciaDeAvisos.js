/**
 * Lo que este móvil recuerda de los avisos (web ADR-018). Es del dispositivo,
 * no de la cuenta: como el idioma elegido, no se borra al cerrar sesión.
 *
 * - «Ahora no» en la tarjeta de Actividad: la esconde 30 días.
 * - El interruptor apagado en el perfil: al abrir la app ya no se vuelve a
 *   mandar el token, aunque el permiso del sistema siga concedido.
 */

/** Cuánto esconde «Ahora no» la tarjeta. */
export const DIAS_DE_AHORA_NO = 30;
const MS_DE_AHORA_NO = DIAS_DE_AHORA_NO * 24 * 60 * 60 * 1000;

const CLAVE_AHORA_NO = 'comebackgolf-avisos-ahora-no';
const CLAVE_APAGADOS = 'comebackgolf-avisos-apagados';

const lee = (clave) => {
  try {
    return globalThis.localStorage.getItem(clave);
  } catch {
    return null;
  }
};

const escribe = (clave, valor) => {
  try {
    if (valor === null) globalThis.localStorage.removeItem(clave);
    else globalThis.localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento (ventana privada): la tarjeta volverá a salir
  }
};

/** «Ahora no»: se apunta cuándo. */
export const aplazaLaTarjeta = (ahora = Date.now()) =>
  escribe(CLAVE_AHORA_NO, String(ahora));

/**
 * Si sigue escondida. Una fecha que no se lee, o en el futuro (el reloj del
 * móvil cambió), no la esconde: mejor preguntar otra vez que no hacerlo nunca.
 */
export const laTarjetaEstaAplazada = (ahora = Date.now()) => {
  const cuando = Number(lee(CLAVE_AHORA_NO));
  if (!Number.isFinite(cuando) || cuando <= 0 || cuando > ahora) return false;
  return ahora - cuando < MS_DE_AHORA_NO;
};

/** @param {boolean} apagados */
export const apuntaQueLosApago = (apagados) =>
  escribe(CLAVE_APAGADOS, apagados ? '1' : null);

export const losApagoAqui = () => lee(CLAVE_APAGADOS) === '1';
