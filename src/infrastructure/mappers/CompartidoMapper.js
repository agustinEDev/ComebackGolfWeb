import {
  EstadoDelCompartido,
  ProblemaDelCompartido,
  RUTA_DE_LA_IMAGEN,
  esRutaDeLaImagen,
} from '../../domain/value_objects/Compartido';
import { esNoEncontrada } from '../../utils/noEncontrada';
import { rutaPropia as rutaDeEsteSitio } from '../../utils/auth';

/**
 * La ficha pública de un compartido (`GET /api/v1/shares/{ref}`, ADR-068), a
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
 * Lo creado: el enlace, el mensaje SIN el enlace al final (la hoja de compartir y
 * WhatsApp Web lo añaden aparte: si no, saldría dos veces) y la ruta de la imagen
 * de cada tema (null si no es la de un compartido).
 */
export const aCompartidoCreado = (api) => {
  const url = String(api?.url ?? '');
  const texto = String(api?.text ?? '');
  const mensaje =
    url && texto.endsWith(url) ? texto.slice(0, -url.length) : texto;
  const ruta = (tema) => {
    const candidata = api?.image_paths?.[tema];
    return esRutaDeLaImagen(candidata) ? candidata : null;
  };
  return {
    url,
    mensaje: mensaje.trim(),
    rutasDeLaImagen: { light: ruta('light'), dark: ruta('dark') },
  };
};

/** El problema de un error al crear: los de ver, más el 409 y el 429. */
export const problemaAlCrear = (error) => {
  const status = error?.status ?? error?.response?.status;
  if (error?.sinConexion === true) return ProblemaDelCompartido.OFFLINE;
  // El tope diario (SHARE_LIMIT_REACHED) y el de peticiones por minuto: lo mismo
  if (status === 429) return ProblemaDelCompartido.LIMIT_REACHED;
  if (status === 409) return ProblemaDelCompartido.NOT_AVAILABLE;
  return problemaDelError(error);
};
