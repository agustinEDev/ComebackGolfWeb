/**
 * El idioma y la zona horaria de la cuenta (API ADR-064, web ADR-018).
 *
 * La API los usa para escribir los avisos del móvil en el idioma de quien los
 * recibe y para no hacerlos sonar de noche en su zona. Aquí viven las dos
 * reglas que decide la web, sin React ni red, para que se puedan probar solas.
 */

/** Los idiomas que guarda la cuenta: los de la aplicación. */
export const IDIOMAS_DE_LA_CUENTA = Object.freeze(['es', 'en']);

/** El largo máximo de una zona que acepta la API. */
export const MAXIMO_DE_LA_ZONA = 64;

/**
 * `es`/`en` en cualquier caso, o una etiqueta regional (`es-ES`, `en_GB`) como
 * su idioma; lo demás no es un idioma de la cuenta.
 * @param {unknown} valor
 * @returns {'es'|'en'|null}
 */
export const normalizaIdioma = (valor) => {
  if (typeof valor !== 'string') return null;
  const base = valor.trim().toLowerCase().split(/[-_]/)[0];
  return IDIOMAS_DE_LA_CUENTA.includes(base)
    ? /** @type {'es'|'en'} */ (base)
    : null;
};

/**
 * Al entrar o al recuperar la sesión: si la cuenta tiene un idioma, manda, y la
 * interfaz se pone en él; si no tiene, se le guarda el de la interfaz.
 * @param {{idiomaDeLaCuenta: unknown, idiomaDeLaInterfaz: unknown}} p
 * @returns {{ponEnLaInterfaz: 'es'|'en'|null, guardaEnLaCuenta: 'es'|'en'|null}}
 */
export const decideElIdioma = ({ idiomaDeLaCuenta, idiomaDeLaInterfaz }) => {
  const cuenta = normalizaIdioma(idiomaDeLaCuenta);
  const interfaz = normalizaIdioma(idiomaDeLaInterfaz);
  if (cuenta) {
    return {
      ponEnLaInterfaz: cuenta === interfaz ? null : cuenta,
      guardaEnLaCuenta: null,
    };
  }
  return { ponEnLaInterfaz: null, guardaEnLaCuenta: interfaz };
};

/**
 * Una zona que se puede mandar a la API: texto de 1 a 64 caracteres, tal cual
 * (si la API no la conoce, la ignora o responde 422).
 * @param {unknown} zona
 * @returns {string|null}
 */
export const zonaQueSePuedeMandar = (zona) =>
  typeof zona === 'string' && zona !== '' && zona.length <= MAXIMO_DE_LA_ZONA
    ? zona
    : null;

/**
 * La zona del dispositivo, solo si es distinta de la guardada (tal cual: la
 * API distingue mayúsculas). Sin una zona que se pueda mandar, nada.
 * @param {{zonaDeLaCuenta: unknown, zonaDelDispositivo: unknown}} p
 * @returns {string|null}
 */
export const zonaQueGuardar = ({ zonaDeLaCuenta, zonaDelDispositivo }) => {
  const zona = zonaQueSePuedeMandar(zonaDelDispositivo);
  return zona === null || zona === zonaDeLaCuenta ? null : zona;
};
