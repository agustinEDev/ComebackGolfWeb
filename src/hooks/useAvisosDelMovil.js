import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  deletePushTokenUseCase,
  registerPushTokenUseCase,
} from '../composition';
import {
  abreLosAjustesDelMovil,
  estadoDelPermiso,
  hayAvisosDelMovil,
  pidePermiso,
} from '../utils/avisosDelMovil';
import {
  apuntaLaEleccion,
  eleccionDeAvisos,
} from '../utils/preferenciaDeAvisos';
import {
  ponRegistroDeAvisos,
  registroDeAvisos,
  suscribeALosRegistrosDeAvisos,
  versionDeLosRegistrosDeAvisos,
} from '../services/registrosDeAvisos';
import { useAuth } from './useAuth';
import { loQueHaySobreLaSesion } from '../services/sesionCompartida';

/**
 * Los avisos del móvil en la web (web ADR-018; API ADR-063). Todo esto solo
 * hace algo dentro de la app de las tiendas con el plugin `AvisosDelMovil`:
 * fuera, ni pide nada ni pinta nada.
 *
 * Cada cuenta elige en cada móvil (Agustín, 5 dic 2026): el token solo se
 * vuelve a mandar al abrir para la cuenta que pulsó «Activar» aquí, y solo un
 * «Activar» explícito cambia lo que eligió.
 */

/**
 * Pide el permiso (o lo da por sabido) y, concedido, guarda el token del
 * dispositivo de la sesión. No apunta ninguna elección.
 * @returns {Promise<'activados'|'denegado'|'fallo'>}
 */
const guardaElToken = async () => {
  const r = await pidePermiso();
  if (r.permiso === 'denegado') return 'denegado';
  if (r.permiso !== 'concedido' || !r.token || !r.plataforma) return 'fallo';
  try {
    await registerPushTokenUseCase.execute({
      platform: r.plataforma,
      token: r.token,
      apnsEnvironment: r.entorno,
    });
  } catch {
    return 'fallo';
  }
  return 'activados';
};

/**
 * «Activar», pulsado por la cuenta: el único camino que apunta «activados».
 * @param {string|null} cuenta
 */
const activaLosAvisos = async (cuenta) => {
  ponRegistroDeAvisos(cuenta, 'enCurso');
  const resultado = await guardaElToken();
  if (resultado === 'activados') {
    apuntaLaEleccion(cuenta, 'activados');
    ponRegistroDeAvisos(cuenta, 'ok');
  } else {
    ponRegistroDeAvisos(cuenta, resultado === 'fallo' ? 'fallo' : null);
  }
  return resultado;
};

/** Quién tiene la sesión ahora mismo, sin preguntar al servidor. */
const cuentaDeLaSesion = () => loQueHaySobreLaSesion().user?.id ?? null;

/**
 * Al abrir la app: solo si esta cuenta los activó aquí y el permiso sigue
 * concedido. Se comprueba la elección justo antes y justo después del PUT: si
 * los apagó mientras tanto, se quita el token que acaba de guardarse. Este
 * camino nunca cambia la elección.
 *
 * Y es de esa cuenta (M2, revisión de seguridad): justo antes del PUT, la
 * sesión tiene que seguir siendo suya y el efecto seguir vivo; si al acabar el
 * PUT la sesión es de otra cuenta, el token se quita (el PUT pudo salir ya con
 * la sesión de la otra). Que solo se haya desmontado no lo quita: volver a
 * montarse con la misma cuenta lo habrá mandado otra vez.
 * @param {string} cuenta
 * @param {() => boolean} cancelado
 */
const reenviaElTokenAlAbrir = async (cuenta, cancelado) => {
  if (eleccionDeAvisos(cuenta) !== 'activados') return;
  if ((await estadoDelPermiso()) !== 'concedido') return;
  if (
    cancelado() ||
    cuentaDeLaSesion() !== cuenta ||
    eleccionDeAvisos(cuenta) !== 'activados'
  )
    return;
  ponRegistroDeAvisos(cuenta, 'enCurso');
  const resultado = await guardaElToken();
  if (
    cuentaDeLaSesion() !== cuenta ||
    eleccionDeAvisos(cuenta) !== 'activados'
  ) {
    if (resultado === 'activados')
      await deletePushTokenUseCase.execute().catch(() => {});
    ponRegistroDeAvisos(cuenta, null);
    return;
  }
  ponRegistroDeAvisos(cuenta, resultado === 'activados' ? 'ok' : 'fallo');
};

/**
 * Lo que necesitan la tarjeta de Actividad y el interruptor del perfil.
 * `permiso` es null mientras no se sabe (y siempre fuera de la app).
 * `activados`: el permiso concedido Y el token de esta cuenta guardado bien en
 * esta carga. `eleccion`: lo que esta cuenta eligió en este móvil, o null.
 */
export const useAvisosDelMovil = () => {
  const cuenta = useAuth().user?.id ?? null;
  const [disponible] = useState(hayAvisosDelMovil);
  const [permiso, setPermiso] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const montado = useRef(true);
  // Se vuelve a pintar cuando cambia un registro o una elección
  useSyncExternalStore(
    suscribeALosRegistrosDeAvisos,
    versionDeLosRegistrosDeAvisos,
    versionDeLosRegistrosDeAvisos,
  );
  const eleccion = eleccionDeAvisos(cuenta);
  const registro = registroDeAvisos(cuenta);

  useEffect(() => {
    montado.current = true;
    if (!disponible) return undefined;
    const mira = () =>
      estadoDelPermiso().then((p) => {
        if (montado.current) setPermiso(p);
      });
    mira();
    // Al volver de los ajustes del sistema el permiso puede haber cambiado
    const alVolver = () => {
      if (globalThis.document.visibilityState === 'visible') mira();
    };
    globalThis.document.addEventListener('visibilitychange', alVolver);
    return () => {
      montado.current = false;
      globalThis.document.removeEventListener('visibilitychange', alVolver);
    };
  }, [disponible]);

  const activa = useCallback(async () => {
    setOcupado(true);
    try {
      const resultado = await activaLosAvisos(cuenta);
      if (montado.current) {
        if (resultado === 'activados') setPermiso('concedido');
        else if (resultado === 'denegado') setPermiso('denegado');
      }
      return resultado;
    } finally {
      if (montado.current) setOcupado(false);
    }
  }, [cuenta]);

  const desactiva = useCallback(async () => {
    setOcupado(true);
    try {
      await deletePushTokenUseCase.execute();
      apuntaLaEleccion(cuenta, 'apagados');
      ponRegistroDeAvisos(cuenta, null);
      return true;
    } catch {
      return false;
    } finally {
      if (montado.current) setOcupado(false);
    }
  }, [cuenta]);

  return {
    disponible,
    cuenta,
    permiso,
    eleccion,
    activados:
      permiso === 'concedido' && eleccion === 'activados' && registro === 'ok',
    // Guardando el token (al abrir o al activar): el interruptor espera
    ocupado: ocupado || registro === 'enCurso',
    activa,
    desactiva,
    abreAjustes: abreLosAjustesDelMovil,
  };
};

/**
 * Al abrir la app con sesión, una vez por montaje y cuenta: vuelve a mandar el
 * token de la cuenta que los activó en este móvil (puede cambiar, y al cerrar
 * sesión la API lo quita). Nunca pregunta al usuario.
 */
export const useTokenAlAbrir = () => {
  const { user, sinConfirmar } = useAuth();
  const cuenta = user?.id ?? null;
  // Con la sesión sin confirmar (la app abierta sin red) no se manda: se manda
  // cuando el servidor la confirma
  const confirmada = !sinConfirmar;
  useEffect(() => {
    if (!cuenta || !confirmada || !hayAvisosDelMovil()) return undefined;
    let cancelado = false;
    reenviaElTokenAlAbrir(cuenta, () => cancelado).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [cuenta, confirmada]);
};
