import {
  EstadoDelCompartido,
  ProblemaDelCompartido,
  RUTA_DE_LA_IMAGEN,
  esRutaDeLaImagen,
} from '../../domain/value_objects/Compartido';
import { esNoEncontrada } from '../../utils/noEncontrada';
import { SITIO } from '../../utils/sitio';
import { rutaPropia as rutaDeEsteSitio } from '../../utils/auth';

/**
 * La ficha pública de un compartido (`GET /api/v1/shares/{ref}`, ADR-069), a
 * camelCase, y sus errores a un problema con nombre.
 */

/**
 * La imagen en los dos temas: la página enseña la del tema de quien la abre (en
 * claro todo claro), no la que eligió quien la compartió. Una ruta que no es la
 * de una imagen compartida, ninguna.
 */
const imagenesDe = (ruta) => {
  const partes = typeof ruta === 'string' ? RUTA_DE_LA_IMAGEN.exec(ruta) : null;
  if (!partes) return null;
  return { light: `${partes[1]}light.png`, dark: `${partes[1]}dark.png` };
};

/**
 * Solo una pantalla de esta web, con la misma regla que la vuelta tras entrar: ni
 * `//otro.sitio`, ni `/\otro`, ni caracteres de control (`/\t/otro` queda en `//otro`).
 */
const rutaPropia = (ruta) =>
  typeof ruta === 'string' ? rutaDeEsteSitio(ruta) : null;

/** La ficha. Un estado que no se conoce (o sin él), la genérica. */
export const aFicha = (api) => {
  if (api?.state !== EstadoDelCompartido.OK) {
    return {
      estado: EstadoDelCompartido.GONE,
      tipo: null,
      alcance: null,
      etiqueta: null,
      chip: null,
      titulo: null,
      quienComparte: null,
      imagenes: null,
      rutaParaAbrir: null,
    };
  }
  return {
    estado: EstadoDelCompartido.OK,
    tipo: api.kind ?? null,
    alcance: api.scope ?? null,
    etiqueta: api.label ?? null,
    chip: api.chip ?? null,
    titulo: api.title ?? null,
    quienComparte: api.sharer_name ?? null,
    imagenes: imagenesDe(api.image_path),
    rutaParaAbrir: rutaPropia(api.open_path),
  };
};

/** El problema de un error de la API. */
export const problemaDelError = (error) => {
  // Sin red: solo lo que `apiRequest` marca como tal
  if (error?.sinConexion === true) return ProblemaDelCompartido.OFFLINE;
  if (esNoEncontrada(error)) return ProblemaDelCompartido.NOT_FOUND;
  return ProblemaDelCompartido.UNKNOWN;
};

/**
 * Lo creado: el enlace (null si no es la página de un compartido en esta web o en la
 * oficial), el mensaje SIN el enlace al final (la hoja de compartir y WhatsApp Web
 * lo añaden aparte: si no, saldría dos veces) y la ruta de la imagen de cada tema
 * (null si no es la de un compartido).
 */
// La página de un compartido: «/c/<ref>», sin búsqueda ni fragmento
const PAGINA_DE_UN_COMPARTIDO = /^\/c\/[A-Za-z0-9_-]{32}$/;

/** El enlace, solo si es la página de un compartido en esta web o en la oficial. */
const enlacePropio = (url) => {
  let leida;
  try {
    leida = new globalThis.URL(url);
  } catch {
    return null;
  }
  const deAqui = [
    globalThis.location?.origin,
    new globalThis.URL(SITIO).origin,
  ];
  return deAqui.includes(leida.origin) &&
    PAGINA_DE_UN_COMPARTIDO.test(leida.pathname) &&
    !leida.search &&
    !leida.hash
    ? url
    : null;
};

export const aCompartidoCreado = (api) => {
  const url = String(api?.url ?? '');
  const texto = String(api?.text ?? '');
  const sinEnlace =
    url && texto.endsWith(url) ? texto.slice(0, -url.length) : texto;
  // Sin el «:» que presentaba el enlace: la hoja y WhatsApp Web lo ponen detrás
  const mensaje = sinEnlace.replace(/[\s:]+$/, '');
  const ruta = (tema) => {
    const candidata = api?.image_paths?.[tema];
    return esRutaDeLaImagen(candidata) ? candidata : null;
  };
  return {
    url: enlacePropio(url),
    mensaje: mensaje.trim(),
    rutasDeLaImagen: { light: ruta('light'), dark: ruta('dark') },
  };
};

/** El problema de un error al crear: los de ver, más el 409 y el 429. */
export const problemaAlCrear = (error) => {
  const status = error?.status ?? error?.response?.status;
  if (error?.sinConexion === true) return ProblemaDelCompartido.OFFLINE;
  // El tope diario no se arregla volviendo a probar; el de peticiones por minuto, sí
  if (status === 429)
    return error?.errorCode === 'SHARE_LIMIT_REACHED'
      ? ProblemaDelCompartido.LIMIT_REACHED
      : ProblemaDelCompartido.TOO_MANY_REQUESTS;
  if (status === 422) return ProblemaDelCompartido.NOT_SUPPORTED;
  if (status === 409) return ProblemaDelCompartido.NOT_AVAILABLE;
  return problemaDelError(error);
};
