import {
  aplazaPorCuenta,
  borraPorCuenta,
  sigueAplazado,
} from './aplazamientoPorCuenta';

/**
 * «Más tarde» en la fila «Configura tu hándicap» de Inicio (Agustín, 5 dic
 * 2026): la esconde 7 días a esa cuenta en ese móvil; después vuelve si sigue
 * sin hándicap. El número del icono la sigue contando (lo calcula la API).
 */

export const DIAS_DE_MAS_TARDE_DEL_HANDICAP = 7;
const PREFIJO = 'comebackgolf-handicap-mas-tarde:';

export const aplazaLaFilaDelHandicap = (cuenta, ahora = Date.now()) =>
  aplazaPorCuenta(PREFIJO, cuenta, ahora);

export const laFilaDelHandicapEstaAplazada = (cuenta, ahora = Date.now()) =>
  sigueAplazado(PREFIJO, cuenta, DIAS_DE_MAS_TARDE_DEL_HANDICAP, ahora);

/** Al eliminar la cuenta (B5). */
export const olvidaElMasTardeDelHandicap = (cuenta) =>
  borraPorCuenta(PREFIJO, cuenta);

/**
 * Si un «Más tarde» pulsado en `desde` sigue valiendo ahora: lo recordado en
 * esta carga (sin almacenamiento) tampoco dura más de 7 días (CodeRabbit #12).
 * @param {number|null|undefined} desde
 * @param {number} [ahora]
 */
export const masTardeVigente = (desde, ahora = Date.now()) =>
  Number.isFinite(desde) &&
  desde <= ahora &&
  ahora - desde < DIAS_DE_MAS_TARDE_DEL_HANDICAP * 24 * 60 * 60 * 1000;
