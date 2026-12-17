// El identificador de la app de Android (capacitor.config.json de ComebackGolfApp)
export const PAQUETE_DE_LA_APP = 'com.comebackgolf.app';

/**
 * El enlace que abre la app de Android con esta misma vuelta (ADR-014): un
 * `intent:` de Chrome dirigido SOLO a nuestro paquete. Lleva las claves de la
 * vuelta que se le piden (el código o el ticket, el error y el state) y nada
 * más de lo que traiga la URL; van escapadas, así que nada de lo que llegue
 * puede cerrar la consulta y escribir su propio destino.
 * Con el host de esta página: en producción es el que acepta la app; en local o
 * en el Kind la app lo ignora, así que este camino solo se prueba contra el sitio
 * de verdad.
 * El código (o el ticket) no sirve sin el secreto que no ha salido de la app;
 * aun así no se escribe en la página (ni en un `href`): se quitó de la barra de
 * direcciones para que no lo copie la grabación de sesiones, y de un atributo lo
 * copiaría igual. Se guarda aparte y se navega a él al pulsar.
 * @param {URLSearchParams} searchParams La consulta de la vuelta
 * @param {string} ruta La dirección de vuelta de la app (su App Link)
 * @param {string[]} claves Las que se devuelven; la primera es la del éxito
 * @returns {string|null} Null si no hay ni éxito ni error que devolver
 */
export const enlaceDeVueltaALaApp = (searchParams, ruta, claves) => {
  const vuelta = new globalThis.URLSearchParams();
  for (const clave of claves) {
    const valor = searchParams.get(clave);
    if (valor) vuelta.set(clave, valor);
  }
  if (!vuelta.has(claves[0]) && !vuelta.has('error')) return null;
  return `intent://${globalThis.location.host}${ruta}?${vuelta.toString()}#Intent;scheme=https;package=${PAQUETE_DE_LA_APP};end`;
};
