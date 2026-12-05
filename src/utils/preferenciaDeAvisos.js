/**
 * Lo que este móvil recuerda de los avisos (web ADR-018). No se borra al
 * cerrar sesión.
 *
 * - «Ahora no» en la tarjeta de Actividad: la esconde 30 días en este móvil.
 * - El interruptor apagado en el perfil, POR CUENTA en cada móvil (Agustín,
 *   5 dic 2026): al abrir la app ya no se vuelve a mandar el token de esa
 *   cuenta, aunque el permiso del sistema siga concedido. Otra cuenta que entre
 *   en el mismo móvil tiene lo suyo.
 */

/** Cuánto esconde «Ahora no» la tarjeta. */
export const DIAS_DE_AHORA_NO = 30;
const MS_DE_AHORA_NO = DIAS_DE_AHORA_NO * 24 * 60 * 60 * 1000;

const CLAVE_AHORA_NO = 'comebackgolf-avisos-ahora-no';
const PREFIJO_APAGADOS = 'comebackgolf-avisos-apagados:';

/** La clave de una cuenta, o null sin cuenta: entonces no se guarda nada. */
const claveDeApagados = (cuenta) =>
  typeof cuenta === 'string' && cuenta !== ''
    ? `${PREFIJO_APAGADOS}${cuenta}`
    : null;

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

/**
 * @param {boolean} apagados
 * @param {string|null|undefined} cuenta el id de la cuenta
 */
export const apuntaQueLosApago = (apagados, cuenta) => {
  const clave = claveDeApagados(cuenta);
  if (clave) escribe(clave, apagados ? '1' : null);
};

/** @param {string|null|undefined} cuenta el id de la cuenta */
export const losApagoAqui = (cuenta) => {
  const clave = claveDeApagados(cuenta);
  return clave !== null && lee(clave) === '1';
};
