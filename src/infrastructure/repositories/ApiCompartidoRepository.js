import ICompartidoRepository from '../../domain/repositories/ICompartidoRepository';
import { CompartidoError } from '../../domain/value_objects/Compartido';
import { aFicha, problemaDelError } from '../mappers/CompartidoMapper';
import apiRequest from '../http/api.js';
import { segmento, urlDeImagenDeLaApi } from '../http/api';

/**
 * Lo compartido por WhatsApp, por `apiRequest`: con la sesión si la hay (la API
 * la admite opcional y entonces da la pantalla del destino). Las imágenes salen
 * con la dirección entera de la API, para un `<img>`.
 *
 * - GET /api/v1/shares/{ref}
 */
class ApiCompartidoRepository extends ICompartidoRepository {
  async ver(token) {
    try {
      const ficha = aFicha(
        await apiRequest(`/api/v1/shares/${segmento(token)}`),
      );
      // La imagen, en la API (otro subdominio en producción): su dirección entera
      const imagenes = ficha.imagenes && {
        light: urlDeImagenDeLaApi(ficha.imagenes.light),
        dark: urlDeImagenDeLaApi(ficha.imagenes.dark),
      };
      return { ...ficha, imagenes };
    } catch (error) {
      throw new CompartidoError(problemaDelError(error), { cause: error });
    }
  }
}

export default ApiCompartidoRepository;
