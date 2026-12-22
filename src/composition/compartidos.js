import ApiCompartidoRepository from '../infrastructure/repositories/ApiCompartidoRepository';
// Sin usar nada de él: lo que cablea el arranque ya va en el arranque, y
// alcanzarlo entero desde aquí evita que el empaquetador saque del arranque
// trozos sueltos (el cliente de la API, el usuario) solo porque lo compartido usa
// algunos: cada trozo de más pesa en el presupuesto del arranque (#374)
import './arranque';
import VerCompartidoUseCase from '../application/use_cases/share/VerCompartidoUseCase';
import CrearCompartidoUseCase from '../application/use_cases/share/CrearCompartidoUseCase';
import ImagenDelCompartidoUseCase from '../application/use_cases/share/ImagenDelCompartidoUseCase';

/**
 * Los casos de uso de lo compartido por WhatsApp (ADR-069 del backend), en su
 * propio módulo, como `./enlacesDeInvitacion`: solo los importan la página
 * `/c/:token` y la hoja de compartir, que se cargan aparte, así que lo suyo (el
 * repositorio y estos casos de uso) no pesa en el arranque (#374). Importa
 * `./arranque` (arriba) sin usarlo: ese ya está en el arranque, y alcanzarlo
 * entero mantiene sus trozos como están. La composition root entera no: desde
 * el 22 dic 2026 no va en el arranque, y `/c/:token` no tiene por qué bajarla.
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
