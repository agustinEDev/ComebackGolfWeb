import { esNoEncontrada } from './noEncontrada';
/**
 * Qué se dice cuando falla eliminar la cuenta propia, pedir su código o
 * denunciar a un jugador (1 dic 2026): la clave del texto, por el `errorCode`
 * de la API y, si no lo trae, por el estado. Las claves sin espacio de nombres
 * son de `profile` (eliminar) o de `playerProfile` (denunciar).
 */

import { diaEnElIdioma } from './diaDeLaSesion';

const SIN_CONEXION = 'common:sinConexion.mensaje';

const sinRed = (error) => error?.sinConexion === true;

/** @param {any} error */
export const claveDelErrorAlEliminar = (error) => {
  if (sinRed(error)) return SIN_CONEXION;
  const codigo = error?.errorCode;
  // El 401 que llega aquí es la contraseña: el de token se refresca, o cierra la
  // sesión, antes de volver (RUTAS_CON_CONTRASENA_ACTUAL)
  if (codigo === 'CURRENT_PASSWORD_INCORRECT' || error?.status === 401)
    return 'edit.linkedAccounts.wrongPassword';
  if (codigo === 'INVALID_DELETION_CODE')
    return 'deleteAccount.errors.invalidCode';
  if (codigo === 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT')
    return 'deleteAccount.errors.admin';
  // La cuenta no confirma con lo que se ha mandado (contraseña o código): la
  // página cambia de método y dice el texto del que toca
  if (codigo === 'CONFIRMATION_METHOD_MISMATCH')
    return 'deleteAccount.errors.methodMismatch';
  if (error?.status === 429) return 'deleteAccount.errors.tooMany';
  return 'deleteAccount.errors.generic';
};

/** @param {any} error */
export const claveDelErrorAlPedirElCodigo = (error) => {
  if (sinRed(error)) return SIN_CONEXION;
  if (error?.errorCode === 'ACCOUNT_HAS_PASSWORD')
    return 'deleteAccount.errors.hasPassword';
  if (error?.errorCode === 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT')
    return 'deleteAccount.errors.admin';
  if (error?.status === 429) return 'deleteAccount.errors.tooManyCodes';
  return 'deleteAccount.errors.codeNotSent';
};

/** @param {any} error */
export const claveDelErrorAlDenunciar = (error) => {
  if (sinRed(error)) return SIN_CONEXION;
  if (error?.errorCode === 'REPORT_LIMIT_REACHED') return 'report.errors.limit';
  // Otro 429 es el límite por minuto de las peticiones, no el de las denuncias del
  // día: «inténtalo mañana» sería falso (CodeRabbit)
  if (error?.status === 429) return 'common:demasiadasPeticiones';
  if (error?.errorCode === 'CANNOT_REPORT_YOURSELF')
    return 'report.errors.yourself';
  if (error?.status === 404) return 'report.errors.notFound';
  if (error?.status === 422) return 'report.errors.invalid';
  return 'report.errors.generic';
};

/** La cuenta está en algo que no ha terminado (2 dic 2026): no se puede eliminar. */
export const CUENTA_EN_JUEGO = 'ACCOUNT_IN_ACTIVE_COMPETITION';
/** La cuenta ya se eliminó: queda «Jugador eliminado» y no se toca más. */
export const CUENTA_ELIMINADA = 'ACCOUNT_ANONYMIZED';

/**
 * Si la cuenta que se gestiona ya estaba eliminada (2 dic 2026): reactivarla o
 * editarla da 409 `ACCOUNT_ANONYMIZED`, y eliminarla otra vez, 404 de la API.
 *
 * @param {any} error
 * @param {{alEliminar?: boolean}} [opciones]
 */
export const esCuentaYaEliminada = (error, { alEliminar = false } = {}) =>
  error?.errorCode === CUENTA_ELIMINADA ||
  // Solo el 404 de la API (FE #1269): el de un proxy, una CDN o un portal
  // cautivo no dice nada de la cuenta
  (alEliminar && esNoEncontrada(error));

// Los papeles que la API manda para cada tipo; uno que no se conoce lleva el genérico
const ROLES = {
  // `requested`: su solicitud para entrar, pendiente (la API ya no la manda
  // desde el 12 dic 2026: se retiran solas; se queda por compatibilidad);
  // `invited`: una invitación que no ha respondido
  competition: [
    'enrolled',
    'organizer',
    'captain',
    'vice_captain',
    'paired',
    'requested',
    'invited',
  ],
  quick_match: ['creator', 'player'],
};
const TODOS_LOS_ROLES = new Set(Object.values(ROLES).flat());

// La fecha de una partida rápida, larga y en el idioma de quien mira
const FORMATO_DE_LA_PARTIDA = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
};

const PREFIJO = 'common:accountBlocking';

// Una fecha con hora ISO, con su huso o en UTC: `2026-12-01T18:30:00+01:00`
const FECHA_Y_HORA =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/**
 * El día de una partida rápida, en el idioma de quien mira. La API manda el
 * instante con su huso (2 dic 2026): el día es el de ese instante en el huso de
 * quien mira, sin la hora. Un día sin hora vale igual; lo que no es una fecha, null.
 */
const diaDeLaPartida = (nombre, idioma) => {
  if (!FECHA_Y_HORA.test(nombre))
    return diaEnElIdioma(nombre, idioma, FORMATO_DE_LA_PARTIDA);
  const instante = new Date(nombre);
  if (Number.isNaN(instante.getTime())) return null;
  // Un idioma que `Intl` no entiende («es_ES») lanza: entonces, el del navegador
  try {
    return instante.toLocaleDateString(idioma, FORMATO_DE_LA_PARTIDA);
  } catch {
    return instante.toLocaleDateString(undefined, FORMATO_DE_LA_PARTIDA);
  }
};

/**
 * La clave del papel de la cuenta en lo que la bloquea: «organizador», «jugador»…
 * Uno que no se conoce, o que no es de ese tipo, el genérico.
 *
 * @param {string} tipo - `competition`, `quick_match` u otro
 * @param {string} rol
 */
export const claveDelPapel = (tipo, rol) => {
  // Con `Object.hasOwn`: el tipo y el papel vienen de la API, y `constructor` o
  // `toString` no pueden sacar nada de Object.prototype
  const conocidos = Object.hasOwn(ROLES, tipo) ? ROLES[tipo] : null;
  const vale = conocidos ? conocidos.includes(rol) : TODOS_LOS_ROLES.has(rol);
  return `${PREFIJO}.role.${vale ? rol : 'unknown'}`;
};

const texto = (valor) =>
  typeof valor === 'string' && valor.trim() !== '' ? valor.trim() : null;

/**
 * Una cosa de las que bloquean, lista para pintarse: el texto (clave y valores),
 * a dónde lleva (o `null`) y la clave del papel.
 */
const describeElBloqueo = (bloqueo, idioma, indice) => {
  const tipo = bloqueo.type;
  const id = texto(String(bloqueo.id ?? ''));
  const nombre = texto(bloqueo.name);
  // Con el índice: la misma cosa puede venir dos veces, con papeles distintos
  const clave = `${tipo ?? 'otro'}-${id ?? ''}-${indice}`;
  const papel = claveDelPapel(tipo, bloqueo.role);

  if (tipo === 'competition') {
    return {
      clave,
      ruta: id ? `/competitions/${encodeURIComponent(id)}` : null,
      texto: nombre
        ? { clave: `${PREFIJO}.item.competition`, valores: { name: nombre } }
        : { clave: `${PREFIJO}.item.unnamedCompetition`, valores: {} },
      papel,
    };
  }
  if (tipo === 'quick_match') {
    // El nombre de una partida rápida es su fecha; si no se lee, tal cual
    const dia = nombre ? (diaDeLaPartida(nombre, idioma) ?? nombre) : null;
    return {
      clave,
      ruta: id ? `/quick-matches/${encodeURIComponent(id)}/scoring` : null,
      texto: dia
        ? { clave: `${PREFIJO}.item.quickMatch`, valores: { date: dia } }
        : { clave: `${PREFIJO}.item.unnamedQuickMatch`, valores: {} },
      papel,
    };
  }
  // Un tipo nuevo de la API: se enseña igual, sin enlace
  return {
    clave,
    ruta: null,
    texto: nombre
      ? { clave: `${PREFIJO}.item.other`, valores: { name: nombre } }
      : { clave: `${PREFIJO}.item.unnamed`, valores: {} },
    papel,
  };
};

/**
 * Lo que impide eliminar la cuenta, si el fallo es ese (409
 * `ACCOUNT_IN_ACTIVE_COMPETITION`): la lista de `blocking`, ya descrita. Si el
 * fallo es otro, `null`. Sin lista, o con una rara, una lista vacía: el aviso
 * sigue saliendo.
 *
 * @param {any} error
 * @param {string} [idioma]
 * @returns {Array<{clave: string, ruta: string|null, texto: {clave: string, valores: object}, papel: string}>|null}
 */
export const bloqueosDelBorrado = (error, idioma) => {
  if (error?.errorCode !== CUENTA_EN_JUEGO) return null;
  const lista = error?.data?.blocking;
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((bloqueo) => bloqueo && typeof bloqueo === 'object')
    .map((bloqueo, indice) => describeElBloqueo(bloqueo, idioma, indice));
};
