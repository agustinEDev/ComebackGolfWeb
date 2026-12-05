import { esLaAppDeLasTiendas } from './standalone';

/**
 * El puente con el plugin nativo `AvisosDelMovil` de ComebackGolfApp (web
 * ADR-018; API ADR-063). Solo existe dentro de la app de las tiendas y solo en
 * una versión que lo traiga: fuera (navegador, PWA, app vieja) todo esto
 * responde «no hay» y la web no pinta nada de avisos.
 *
 * Como `EntrarConApple` y `BarrasDelSistema`: métodos en camelCase y en
 * castellano, y lo que devuelven, también. Nada de aquí lanza: un plugin que
 * falla es un plugin que no está.
 */

/** @typedef {'concedido'|'denegado'|'sin_preguntar'} PermisoDeAvisos */

const PERMISOS = new Set(['concedido', 'denegado', 'sin_preguntar']);
const PLATAFORMAS = new Set(['IOS', 'ANDROID']);
const ENTORNOS = new Set(['production', 'sandbox']);
/** El largo máximo del token que acepta la API. */
export const MAXIMO_DEL_TOKEN = 1024;
/** El número del icono que da la API: de 0 a 99. */
const TOPE_DEL_NUMERO = 99;

/** El plugin, o null si no está (o no es la app de las tiendas). */
export const pluginDeAvisos = () => {
  if (!esLaAppDeLasTiendas()) return null;
  const plugin = globalThis.Capacitor?.Plugins?.AvisosDelMovil;
  return typeof plugin?.estado === 'function' &&
    typeof plugin?.pide === 'function'
    ? plugin
    : null;
};

/** Si aquí hay avisos del móvil: lo único que enseña la tarjeta y el interruptor. */
export const hayAvisosDelMovil = () => pluginDeAvisos() !== null;

/** @returns {PermisoDeAvisos|null} */
const permisoValido = (valor) => (PERMISOS.has(valor) ? valor : null);

/**
 * El permiso del sistema, sin preguntar.
 * @returns {Promise<PermisoDeAvisos|null>} null si no se sabe
 */
export const estadoDelPermiso = async () => {
  const plugin = pluginDeAvisos();
  if (!plugin) return null;
  try {
    return permisoValido((await plugin.estado())?.permiso);
  } catch {
    return null;
  }
};

/**
 * Pide el permiso (la primera vez sale la pregunta del sistema; después
 * contesta sin preguntar) y, concedido, el token del dispositivo.
 * @returns {Promise<{permiso: PermisoDeAvisos|null, token: string|null, plataforma: 'IOS'|'ANDROID'|null, entorno: 'production'|'sandbox'|null}>}
 */
export const pidePermiso = async () => {
  const nada = { permiso: null, token: null, plataforma: null, entorno: null };
  const plugin = pluginDeAvisos();
  if (!plugin) return nada;
  try {
    const r = await plugin.pide();
    const permiso = permisoValido(r?.permiso);
    const plataforma = PLATAFORMAS.has(r?.plataforma) ? r.plataforma : null;
    const token =
      permiso === 'concedido' &&
      typeof r?.token === 'string' &&
      r.token.length > 0 &&
      r.token.length <= MAXIMO_DEL_TOKEN
        ? r.token
        : null;
    // El entorno de APNs solo es de iOS
    const entorno =
      plataforma === 'IOS' && ENTORNOS.has(r?.entorno) ? r.entorno : null;
    return { permiso, token, plataforma, entorno };
  } catch {
    return nada;
  }
};

/** Lo que no vuelve en una promesa, o la que falla, no rompe nada. */
const sinEsperar = (llamada) => {
  try {
    const resultado = llamada();
    if (resultado && typeof resultado.catch === 'function')
      resultado.catch(() => {});
  } catch {
    // Un número o unos ajustes que no se abren no rompen la pantalla
  }
};

/**
 * El número del icono de la app. Entero de 0 a 99, como lo da la API.
 * @param {number} n
 */
export const ponElNumeroEnElIcono = (n) => {
  const plugin = pluginDeAvisos();
  if (typeof plugin?.ponNumero !== 'function') return;
  const numero = Number.isFinite(n)
    ? Math.min(TOPE_DEL_NUMERO, Math.max(0, Math.trunc(n)))
    : 0;
  sinEsperar(() => plugin.ponNumero({ numero }));
};

/** Los ajustes de la app en el sistema: ahí se vuelven a permitir. */
export const abreLosAjustesDelMovil = () => {
  const plugin = pluginDeAvisos();
  if (typeof plugin?.abreAjustes !== 'function') return;
  sinEsperar(() => plugin.abreAjustes());
};

/**
 * Escucha los toques en un aviso (`avisoTocado` → `{ruta}`). La app guarda el
 * toque que abrió la app hasta que alguien escucha.
 * @param {(ruta: unknown) => void} oyente
 * @returns {() => void} deja de escuchar
 */
export const escuchaLosToques = (oyente) => {
  const plugin = pluginDeAvisos();
  if (typeof plugin?.addListener !== 'function') return () => {};
  let quitado = false;
  let asa = null;
  const quita = (a) => sinEsperar(() => a?.remove?.());
  try {
    const resultado = plugin.addListener('avisoTocado', (evento) => {
      if (!quitado) oyente(evento?.ruta);
    });
    // Capacitor 3+ devuelve una promesa del asa; antes, el asa
    if (resultado && typeof resultado.then === 'function') {
      resultado.then(
        (a) => (quitado ? quita(a) : (asa = a)),
        () => {},
      );
    } else {
      asa = resultado;
    }
  } catch {
    return () => {};
  }
  return () => {
    quitado = true;
    quita(asa);
  };
};
