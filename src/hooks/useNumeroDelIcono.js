import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { getAppBadgeUseCase } from '../composition';
import { generacionDeLasNovedades } from '../services/novedadesDeActividad';
import {
  hayAvisosDelMovil,
  ponElNumeroEnElIcono,
} from '../utils/avisosDelMovil';

/**
 * El número del icono de la app de las tiendas (web ADR-018; API ADR-063):
 * el de `GET /users/me/badge`, que es lo nuevo de Actividad más lo que espera
 * a la cuenta. Con la app abierta se pone desde aquí, sin esperar a un aviso.
 *
 * Fuera de la app (o sin el plugin) no se pide nada. El número de Actividad
 * del botón sigue siendo el suyo (`useNovedadesDeActividad`); el del icono es
 * otro, más amplio.
 */

/** Lo mínimo entre dos peticiones por navegar: la API admite 60 por minuto. */
export const MINIMO_ENTRE_NAVEGACIONES_MS = 15_000;

let enVuelo = null;

/**
 * Pide el número y lo pone en el icono. Una petición a la vez; si mientras
 * tanto se cierra la sesión (o se pone a cero Actividad), su número ya no vale.
 * @returns {Promise<void>}
 */
export const refrescaElNumeroDelIcono = () => {
  if (!hayAvisosDelMovil()) return Promise.resolve();
  if (enVuelo) return enVuelo;
  const generacion = generacionDeLasNovedades();
  const promesa = getAppBadgeUseCase
    .execute()
    .then((n) => {
      if (generacion === generacionDeLasNovedades()) ponElNumeroEnElIcono(n);
    })
    .catch(() => {})
    .finally(() => {
      if (enVuelo === promesa) enVuelo = null;
    });
  enVuelo = promesa;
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
};
