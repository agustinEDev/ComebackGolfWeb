import {
  EstadoDelCompartido,
  ProblemaDelCompartido,
} from '../../domain/value_objects/Compartido';
import { esNoEncontrada } from '../../utils/noEncontrada';
import { rutaPropia as rutaDeEsteSitio } from '../../utils/auth';

/**
 * La ficha pública de un compartido (`GET /api/v1/shares/{ref}`, ADR-068), a
 * camelCase, y sus errores a un problema con nombre.
 */

// La ruta de su imagen en la API: «/api/v1/shares/<ref>/image/v<n>/<tema>.png»
const RUTA_DE_LA_IMAGEN =
  /^(\/api\/v1\/shares\/[A-Za-z0-9_-]{32}\/image\/v\d+\/)(light|dark)\.png$/;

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
