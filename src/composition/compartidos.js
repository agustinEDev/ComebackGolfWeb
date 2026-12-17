import ApiCompartidoRepository from '../infrastructure/repositories/ApiCompartidoRepository';
// Sin usar nada de ella: la composition root ya va en el arranque, y alcanzarla
// entera desde aquí evita que el empaquetador saque del arranque trozos sueltos
// (el cliente de la API, el usuario) solo porque lo compartido usa algunos: cada
// trozo de más pesa en el presupuesto del arranque (#374)
import './index';
import VerCompartidoUseCase from '../application/use_cases/share/VerCompartidoUseCase';
import CrearCompartidoUseCase from '../application/use_cases/share/CrearCompartidoUseCase';
import ImagenDelCompartidoUseCase from '../application/use_cases/share/ImagenDelCompartidoUseCase';

/**
 * Los casos de uso de lo compartido por WhatsApp (ADR-068 del backend), en su
 * propio módulo, como `./enlacesDeInvitacion`: solo los importan la página
 * `/c/:token` y la hoja de compartir, que se cargan aparte, así que lo suyo (el
 * repositorio y estos casos de uso) no pesa en el arranque (#374). Importa la
 * composition root (arriba) sin usarla: esa ya está en el arranque, y alcanzarla
 * entera mantiene sus trozos como están.
 */
const compartidoRepository = new ApiCompartidoRepository();

export const verCompartidoUseCase = new VerCompartidoUseCase({
  compartidoRepository,
});
export const crearCompartidoUseCase = new CrearCompartidoUseCase({
  compartidoRepository,
});
export const imagenDelCompartidoUseCase = new ImagenDelCompartidoUseCase({
  compartidoRepository,
});
