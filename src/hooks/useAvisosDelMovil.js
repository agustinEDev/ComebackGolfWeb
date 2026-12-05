import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useNavigate } from 'react-router';
import {
  deletePushTokenUseCase,
  registerPushTokenUseCase,
} from '../composition';
import {
  abreLosAjustesDelMovil,
  escuchaLosToques,
  estadoDelPermiso,
  hayAvisosDelMovil,
  pidePermiso,
} from '../utils/avisosDelMovil';
import {
  apuntaLaEleccion,
  eleccionDeAvisos,
} from '../utils/preferenciaDeAvisos';
import { rutaInternaDelAviso } from '../utils/rutaDeUnAviso';
import { useAuth } from './useAuth';

/**
 * Los avisos del móvil en la web (web ADR-018; API ADR-063). Todo esto solo
 * hace algo dentro de la app de las tiendas con el plugin `AvisosDelMovil`:
 * fuera, ni pide nada ni pinta nada.
 *
 * Cada cuenta elige en cada móvil (Agustín, 5 dic 2026): el token solo se
 * vuelve a mandar al abrir para la cuenta que pulsó «Activar» aquí, y solo un
 * «Activar» explícito cambia lo que eligió.
 */

// Cómo fue guardar el token de cada cuenta en esta carga: 'enCurso', 'ok' o
// 'fallo'. El interruptor solo sale encendido con 'ok': lo que es verdad
const registros = new Map();
const oyentes = new Set();
let version = 0;
const avisa = () => {
  version += 1;
  oyentes.forEach((oyente) => oyente());
};
const ponRegistro = (cuenta, estado) => {
  if (estado === null) registros.delete(cuenta);
  else registros.set(cuenta, estado);
  avisa();
};
const suscribe = (oyente) => {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
};
const leeLaVersion = () => version;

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
  ponRegistro(cuenta, 'enCurso');
  const resultado = await guardaElToken();
  if (resultado === 'activados') {
    apuntaLaEleccion(cuenta, 'activados');
    ponRegistro(cuenta, 'ok');
  } else {
    ponRegistro(cuenta, resultado === 'fallo' ? 'fallo' : null);
  }
  return resultado;
};

/**
 * Al abrir la app: solo si esta cuenta los activó aquí y el permiso sigue
 * concedido. Se comprueba la elección justo antes y justo después del PUT: si
 * los apagó mientras tanto, se quita el token que acaba de guardarse. Este
 * camino nunca cambia la elección.
 * @param {string} cuenta
 */
const reenviaElTokenAlAbrir = async (cuenta) => {
  if (eleccionDeAvisos(cuenta) !== 'activados') return;
  if ((await estadoDelPermiso()) !== 'concedido') return;
  if (eleccionDeAvisos(cuenta) !== 'activados') return;
  ponRegistro(cuenta, 'enCurso');
  const resultado = await guardaElToken();
  if (eleccionDeAvisos(cuenta) !== 'activados') {
    if (resultado === 'activados')
      await deletePushTokenUseCase.execute().catch(() => {});
    ponRegistro(cuenta, null);
    return;
  }
  ponRegistro(cuenta, resultado === 'activados' ? 'ok' : 'fallo');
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
  useSyncExternalStore(suscribe, leeLaVersion, leeLaVersion);
  const eleccion = eleccionDeAvisos(cuenta);
  const registro = cuenta ? (registros.get(cuenta) ?? null) : null;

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
      ponRegistro(cuenta, null);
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
  const cuenta = useAuth().user?.id ?? null;
  useEffect(() => {
    if (!cuenta || !hayAvisosDelMovil()) return;
    reenviaElTokenAlAbrir(cuenta).catch(() => {});
  }, [cuenta]);
};

/**
 * Tocar un aviso lleva a su ruta, solo si es de esta web (`rutaDeUnAviso`).
 * Va sin sesión también: sin ella, la ruta protegida lleva a entrar y vuelve.
 */
export const useToquesEnLosAvisos = () => {
  const navigate = useNavigate();
  useEffect(
    () =>
      escuchaLosToques((ruta) => {
        const destino = rutaInternaDelAviso(ruta);
        if (destino) navigate(destino);
      }),
    [navigate],
  );
};

/** Solo para las pruebas: esto vive en el módulo. */
export const reiniciaLosRegistrosDeAvisos = () => {
  registros.clear();
  avisa();
};
