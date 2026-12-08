import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { getAppBadgeUseCase } from '../composition';
import { generacionDeLasNovedades } from '../services/novedadesDeActividad';
import { cuentaDeLaSesion } from '../services/sesionCompartida';
import {
  estadoDelPermiso,
  hayAvisosDelMovil,
  ponElNumeroEnElIcono,
} from '../utils/avisosDelMovil';
import { avisosEncendidosPara } from '../utils/preferenciaDeAvisos';

/**
 * El número del icono de la app de las tiendas (web ADR-018; API ADR-063):
 * el de `GET /users/me/badge`, que es lo nuevo de Actividad más lo que espera
 * a la cuenta. Con la app abierta se pone desde aquí, sin esperar a un aviso.
 *
 * Solo para una cuenta con los avisos encendidos en este móvil (por defecto,
 * con el permiso concedido; no si los apagó): sin avisos, sin número
 * (Agustín, 5 dic 2026). Apagarlos lo pone a 0, y lo que esté en vuelo ya no
 * lo pinta.
 *
 * Fuera de la app (o sin el plugin) no se pide nada. El número de Actividad
 * del botón sigue siendo el suyo (`useNovedadesDeActividad`); el del icono es
 * otro, más amplio.
 */

/** Lo mínimo entre dos peticiones por navegar: la API admite 60 por minuto. */
export const MINIMO_ENTRE_NAVEGACIONES_MS = 15_000;
/** Lo mínimo entre dos peticiones al volver a la app (revisión, 5 dic 2026). */
export const MINIMO_AL_VOLVER_MS = 10_000;

let enVuelo = null;
let generacionEnVuelo = -1;
let cuentaEnVuelo = null;

/**
 * Pide el número y lo pone en el icono. Si mientras tanto se cierra la sesión,
 * cambia la cuenta, se apagan los avisos o se pone a cero Actividad, su número
 * ya no vale. Dentro de la misma generación y cuenta, una petición a la vez; si
 * cambió con una en vuelo, se pide otra al acabar aquella (CodeRabbit #9).
 * @returns {Promise<void>}
 */
export const refrescaElNumeroDelIcono = () => {
  if (!hayAvisosDelMovil()) return Promise.resolve();
  const cuenta = cuentaDeLaSesion();
  if (!avisosEncendidosPara(cuenta)) return Promise.resolve();
  const generacion = generacionDeLasNovedades();
  if (enVuelo && generacionEnVuelo === generacion && cuentaEnVuelo === cuenta)
    return enVuelo;
  const sigue = () =>
    generacion === generacionDeLasNovedades() &&
    cuentaDeLaSesion() === cuenta &&
    avisosEncendidosPara(cuenta);
  const pide = async () => {
    if ((await estadoDelPermiso()) !== 'concedido' || !sigue()) return;
    const n = await getAppBadgeUseCase.execute();
    if (sigue()) ponElNumeroEnElIcono(n);
  };
  const promesa = (enVuelo ? enVuelo.then(pide) : pide())
    .catch(() => {})
    .finally(() => {
      if (enVuelo === promesa) enVuelo = null;
    });
  enVuelo = promesa;
  generacionEnVuelo = generacion;
  cuentaEnVuelo = cuenta;
  return promesa;
};

/**
 * Lo monta quien vive mientras hay sesión: al abrir la app, al volver a ella y,
 * como mucho cada 15 s, al cambiar de pantalla (lo que se resuelve en una
 * pantalla suele acabar navegando). Actividad, al darse por vista, lo pide
 * aparte.
 */
export const useNumeroDelIcono = () => {
  const { pathname } = useLocation();
  const ultima = useRef(0);

  useEffect(() => {
    if (!hayAvisosDelMovil()) return undefined;
    ultima.current = Date.now();
    refrescaElNumeroDelIcono();
    const alVolver = () => {
      if (globalThis.document.visibilityState !== 'visible') return;
      // Volver y salir varias veces seguidas no son varias peticiones (M1)
      if (Date.now() - ultima.current < MINIMO_AL_VOLVER_MS) return;
      ultima.current = Date.now();
      refrescaElNumeroDelIcono();
    };
    globalThis.document.addEventListener('visibilitychange', alVolver);
    return () =>
      globalThis.document.removeEventListener('visibilitychange', alVolver);
  }, []);

  useEffect(() => {
    if (!hayAvisosDelMovil()) return;
    const ahora = Date.now();
    if (ahora - ultima.current < MINIMO_ENTRE_NAVEGACIONES_MS) return;
    ultima.current = ahora;
    refrescaElNumeroDelIcono();
  }, [pathname]);
};

/** Solo para las pruebas: esto vive en el módulo. */
export const reiniciaElNumeroDelIcono = () => {
  enVuelo = null;
  generacionEnVuelo = -1;
  cuentaEnVuelo = null;
};
