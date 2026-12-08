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
  ponElNumeroEnElIcono,
} from '../utils/avisosDelMovil';
import {
  aplazaLaTarjeta,
  apuntaLaEleccion,
  avisosEncendidosPara,
  eleccionDeAvisos,
  laTarjetaEstaAplazada,
} from '../utils/preferenciaDeAvisos';
import { refrescaElNumeroDelIcono } from './useNumeroDelIcono';
import {
  avisaDeUnCambioEnLosAvisos,
  ponRegistroDeAvisos,
  registroDeAvisos,
  suscribeALosRegistrosDeAvisos,
  versionDeLosRegistrosDeAvisos,
} from '../services/registrosDeAvisos';
import { useAuth } from './useAuth';
import { cuentaDeLaSesion } from '../services/sesionCompartida';

/**
 * Los avisos del móvil en la web (web ADR-018; API ADR-063). Todo esto solo
 * hace algo dentro de la app de las tiendas con el plugin `AvisosDelMovil`:
 * fuera, ni pide nada ni pinta nada.
 *
 * Encendidos por defecto (Agustín, 5 dic 2026): con el permiso del sistema
 * concedido, cada cuenta los tiene encendidos en este móvil salvo que los
 * apague en el perfil ('apagados'). La pregunta del sistema sale solo cuando
 * el usuario pulsa: «Activar» en la tarjeta de Actividad, el interruptor o
 * «Continuar» en la pantalla que la explica al abrir la app (ADR-019).
 */

// Cada intento de guardar el token lleva su número: el último es el dueño del
// token del dispositivo. Uno viejo que acaba tarde no quita el de otro más
// nuevo (CodeRabbit #6)
let ultimoIntento = 0;

/**
 * Pide el permiso (o lo da por sabido) y, concedido, guarda el token del
 * dispositivo de la sesión, solo si el intento sigue valiendo justo antes del
 * PUT (CodeRabbit #8). No apunta ninguna elección.
 * @param {() => boolean} sigueValiendo
 * @returns {Promise<'activados'|'denegado'|'fallo'|'obsoleto'>}
 */
const guardaElToken = async (sigueValiendo) => {
  const r = await pidePermiso();
  if (r.permiso === 'denegado') return 'denegado';
  if (r.permiso !== 'concedido' || !r.token || !r.plataforma) return 'fallo';
  if (!sigueValiendo()) return 'obsoleto';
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
 * Un intento de guardar el token para `cuenta`, ligado a ella: se descarta si
 * antes del PUT la sesión ya no es suya (o se canceló, o los apagó); si acaba
 * cuando ya no vale, se quita el token, salvo que otro intento más nuevo sea
 * ya su dueño. Devuelve si quedó guardado y vale.
 * @param {string} cuenta
 * @param {{cancelado?: () => boolean, quiere: () => boolean}} p
 * @returns {Promise<'activados'|'denegado'|'fallo'|'obsoleto'>}
 */
const intentaGuardar = async (cuenta, { cancelado = () => false, quiere }) => {
  ultimoIntento += 1;
  const intento = ultimoIntento;
  const vale = () => cuentaDeLaSesion() === cuenta && quiere();
  ponRegistroDeAvisos(cuenta, 'enCurso');
  const resultado = await guardaElToken(() => !cancelado() && vale());
  if (resultado === 'activados' && !vale()) {
    if (intento === ultimoIntento)
      await deletePushTokenUseCase.execute().catch(() => {});
    ponRegistroDeAvisos(cuenta, null);
    return 'obsoleto';
  }
  if (resultado === 'obsoleto' || resultado === 'denegado') {
    ponRegistroDeAvisos(cuenta, null);
    return resultado;
  }
  ponRegistroDeAvisos(cuenta, resultado === 'activados' ? 'ok' : 'fallo');
  if (resultado === 'activados') refrescaElNumeroDelIcono();
  return resultado;
};

/**
 * «Activar», pulsado por la cuenta (tarjeta o interruptor): pregunta al
 * sistema si hace falta y guarda el token. Si al acabar sigue siendo de esa
 * cuenta, apunta 'activados' (quita un 'apagados').
 * @param {string|null} cuenta
 */
const activaLosAvisos = async (cuenta) => {
  if (!cuenta) return 'fallo';
  const resultado = await intentaGuardar(cuenta, { quiere: () => true });
  if (resultado === 'activados') apuntaLaEleccion(cuenta, 'activados');
  return resultado;
};

/**
 * Al abrir la app con la sesión confirmada: con el permiso ya concedido y los
 * avisos de esta cuenta encendidos (no 'apagados'), vuelve a mandar el token
 * (puede cambiar, y al cerrar sesión la API lo quita). Este camino nunca
 * pregunta al sistema ni cambia la elección; si los apagó mientras tanto, se
 * quita el token que acaba de guardarse.
 * @param {string} cuenta
 * @param {() => boolean} cancelado
 */
const reenviaElTokenAlAbrir = async (cuenta, cancelado) => {
  if (!avisosEncendidosPara(cuenta)) return;
  if ((await estadoDelPermiso()) !== 'concedido') return;
  if (cancelado() || cuentaDeLaSesion() !== cuenta) return;
  await intentaGuardar(cuenta, {
    cancelado,
    quiere: () => avisosEncendidosPara(cuenta),
  });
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
  // Cada lectura del permiso lleva su número y solo pinta la última: una vieja
  // que llega tarde no pisa una más nueva ni lo que contestó «Activar»
  // (revisión del 8 dic 2026)
  const lecturas = useRef(0);
  const leeElPermiso = useCallback(() => {
    lecturas.current += 1;
    const esta = lecturas.current;
    return estadoDelPermiso().then((p) => {
      if (montado.current && esta === lecturas.current) setPermiso(p);
    });
  }, []);
  // Se vuelve a pintar cuando cambia un registro, una elección o un «Ahora no»
  const version = useSyncExternalStore(
    suscribeALosRegistrosDeAvisos,
    versionDeLosRegistrosDeAvisos,
    versionDeLosRegistrosDeAvisos,
  );
  const eleccion = eleccionDeAvisos(cuenta);
  const registro = registroDeAvisos(cuenta);

  useEffect(() => {
    montado.current = true;
    if (!disponible) return undefined;
    const mira = leeElPermiso;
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
  }, [disponible, leeElPermiso]);

  // Lo que pulsó otro sitio (la pantalla al abrir, la tarjeta o el
  // interruptor) cambia el permiso del sistema: se relee, para que todos digan
  // lo mismo (web ADR-019)
  useEffect(() => {
    if (!disponible || version === 0) return;
    leeElPermiso();
  }, [disponible, version, leeElPermiso]);

  const activa = useCallback(async () => {
    setOcupado(true);
    try {
      const resultado = await activaLosAvisos(cuenta);
      if (montado.current) {
        // Lo que contestó el sistema manda sobre cualquier lectura en vuelo
        if (resultado === 'activados' || resultado === 'denegado')
          lecturas.current += 1;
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
      // Apagados: sin número en el icono (lo que esté en vuelo ya no lo pinta)
      ponElNumeroEnElIcono(0);
      return true;
    } catch {
      return false;
    } finally {
      if (montado.current) setOcupado(false);
    }
  }, [cuenta]);

  // «Ahora no»: el mismo aplazamiento de 30 días para la tarjeta de Actividad y
  // la pantalla al abrir (web ADR-019); los demás sitios se enteran
  const aplaza = useCallback(() => {
    aplazaLaTarjeta(cuenta);
    avisaDeUnCambioEnLosAvisos();
  }, [cuenta]);

  return {
    disponible,
    cuenta,
    permiso,
    eleccion,
    aplazada: laTarjetaEstaAplazada(cuenta),
    aplaza,
    // Encendido es lo que es verdad: permiso concedido, no 'apagados' y el
    // token de esta cuenta guardado bien en esta carga
    activados:
      permiso === 'concedido' && eleccion !== 'apagados' && registro === 'ok',
    // Guardando el token (al abrir o al activar): el interruptor espera
    ocupado: ocupado || registro === 'enCurso',
    activa,
    desactiva,
    abreAjustes: abreLosAjustesDelMovil,
  };
};

/**
 * Al abrir la app con sesión confirmada, una vez por montaje y cuenta: manda el
 * token de la cuenta si sus avisos están encendidos y el permiso concedido.
 * Nunca pregunta al usuario.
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
