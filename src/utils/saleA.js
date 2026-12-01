/**
 * Sale de la aplicación hacia otra dirección (una navegación completa, no del
 * router). Aparte para que quien la use no tenga que escribir la dirección en la
 * página: un `href` queda en el DOM, y de ahí lo copia la grabación de sesiones.
 * @param {string} url
 */
export const saleA = (url) => {
  globalThis.location.href = url;
};
