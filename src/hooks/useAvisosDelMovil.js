import { useCallback, useEffect, useRef, useState } from 'react';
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
import { apuntaQueLosApago, losApagoAqui } from '../utils/preferenciaDeAvisos';
import { rutaInternaDelAviso } from '../utils/rutaDeUnAviso';

/**
 * Los avisos del móvil en la web (web ADR-018; API ADR-063). Todo esto solo
 * hace algo dentro de la app de las tiendas con el plugin `AvisosDelMovil`:
 * fuera, ni pide nada ni pinta nada.
 */

/**
 * Pide el permiso (o lo da por sabido) y, concedido, guarda el token del
 * dispositivo de la sesión.
 * @returns {Promise<'activados'|'denegado'|'fallo'>}
 */
const activaLosAvisos = async () => {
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
  apuntaQueLosApago(false);
  return 'activados';
};

/**
 * Lo que necesitan la tarjeta de Actividad y el interruptor del perfil.
 * `permiso` es null mientras no se sabe (y siempre fuera de la app).
 */
export const useAvisosDelMovil = () => {
  const [disponible] = useState(hayAvisosDelMovil);
  const [permiso, setPermiso] = useState(null);
  const [apagados, setApagados] = useState(losApagoAqui);
  const [ocupado, setOcupado] = useState(false);
  const montado = useRef(true);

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
      const resultado = await activaLosAvisos();
      if (montado.current) {
        if (resultado === 'activados') {
          setPermiso('concedido');
          setApagados(false);
        } else if (resultado === 'denegado') {
          setPermiso('denegado');
        }
      }
      return resultado;
    } finally {
      if (montado.current) setOcupado(false);
    }
  }, []);

  const desactiva = useCallback(async () => {
    setOcupado(true);
    try {
      await deletePushTokenUseCase.execute();
      apuntaQueLosApago(true);
      if (montado.current) setApagados(true);
      return true;
    } catch {
      return false;
    } finally {
      if (montado.current) setOcupado(false);
    }
  }, []);

  return {
    disponible,
    permiso,
    activados: permiso === 'concedido' && !apagados,
    ocupado,
    activa,
    desactiva,
    abreAjustes: abreLosAjustesDelMovil,
  };
};

/**
 * Al abrir la app con sesión: si el permiso ya está concedido y no se apagaron
 * en este móvil, se vuelve a mandar el token (puede cambiar, y al cerrar
 * sesión la API lo quita). Una vez por montaje; nunca pregunta al usuario.
 */
export const useTokenAlAbrir = () => {
  useEffect(() => {
    if (!hayAvisosDelMovil() || losApagoAqui()) return;
    let cancelado = false;
    estadoDelPermiso().then((p) => {
      if (!cancelado && p === 'concedido' && !losApagoAqui())
        activaLosAvisos().catch(() => {});
    });
    return () => {
      cancelado = true;
    };
  }, []);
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
