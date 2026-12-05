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
import { useAuth } from './useAuth';

/**
 * Los avisos del móvil en la web (web ADR-018; API ADR-063). Todo esto solo
 * hace algo dentro de la app de las tiendas con el plugin `AvisosDelMovil`:
 * fuera, ni pide nada ni pinta nada.
 */

/**
 * Pide el permiso (o lo da por sabido) y, concedido, guarda el token del
 * dispositivo de la sesión.
 * @param {string|null} cuenta de quién es el «apagados» que se quita
 * @returns {Promise<'activados'|'denegado'|'fallo'>}
 */
const activaLosAvisos = async (cuenta) => {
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
  apuntaQueLosApago(false, cuenta);
  return 'activados';
};

/**
 * Lo que necesitan la tarjeta de Actividad y el interruptor del perfil.
 * `permiso` es null mientras no se sabe (y siempre fuera de la app).
 */
export const useAvisosDelMovil = () => {
  // El «apagados» es de la cuenta en este móvil (5 dic 2026)
  const cuenta = useAuth().user?.id ?? null;
  const [disponible] = useState(hayAvisosDelMovil);
  const [permiso, setPermiso] = useState(null);
  const [apagadosDe, setApagadosDe] = useState(() => ({
    cuenta,
    apagados: losApagoAqui(cuenta),
  }));
  // Otra cuenta con el hook montado: se lee lo suyo al pintar
  if (apagadosDe.cuenta !== cuenta)
    setApagadosDe({ cuenta, apagados: losApagoAqui(cuenta) });
  const apagados = apagadosDe.apagados;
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
      const resultado = await activaLosAvisos(cuenta);
      if (montado.current) {
        if (resultado === 'activados') {
          setPermiso('concedido');
          setApagadosDe({ cuenta, apagados: false });
        } else if (resultado === 'denegado') {
          setPermiso('denegado');
        }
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
      apuntaQueLosApago(true, cuenta);
      if (montado.current) setApagadosDe({ cuenta, apagados: true });
      return true;
    } catch {
      return false;
    } finally {
      if (montado.current) setOcupado(false);
    }
  }, [cuenta]);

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
 * Al abrir la app con sesión: si el permiso ya está concedido y esta cuenta no
 * los apagó en este móvil, se vuelve a mandar el token (puede cambiar, y al
 * cerrar sesión la API lo quita). Una vez por montaje y cuenta; nunca pregunta
 * al usuario. Sin cuenta no se sabe lo que eligió: no se manda.
 */
export const useTokenAlAbrir = () => {
  const cuenta = useAuth().user?.id ?? null;
  useEffect(() => {
    if (!cuenta || !hayAvisosDelMovil() || losApagoAqui(cuenta)) return;
    let cancelado = false;
    estadoDelPermiso().then((p) => {
      if (!cancelado && p === 'concedido' && !losApagoAqui(cuenta))
        activaLosAvisos(cuenta).catch(() => {});
    });
    return () => {
      cancelado = true;
    };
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
