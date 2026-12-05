import { olvidaLosAvisosDeLaCuenta } from './preferenciaDeAvisos';
import { olvidaElMasTardeDelHandicap } from './handicapMasTarde';

/**
 * Lo que este móvil guarda de una cuenta y sobrevive a cerrar sesión (web
 * ADR-018): la elección de los avisos, su «Ahora no» y el «Más tarde» del
 * hándicap. Al eliminar la cuenta desde la app se borra (B5): ya no hay cuenta
 * a la que le sirva.
 * @param {string|null|undefined} cuenta
 */
export const olvidaLoDeLaCuentaEnEsteMovil = (cuenta) => {
  olvidaLosAvisosDeLaCuenta(cuenta);
  olvidaElMasTardeDelHandicap(cuenta);
};
