/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { useAvisosDelMovil } from '../../hooks/useAvisosDelMovil';
import { debePreguntarAlAbrir } from '../../utils/preguntaDeAvisosAlAbrir';
import {
  aplazaTrasUnaPreguntaSinRespuesta,
  laPreguntaSinRespuestaEstaAplazada,
} from '../../utils/preferenciaDeAvisos';
import { anotaUnaMiga } from '../../utils/sentryHelpers';
import { laCortinaSiguePuesta } from '../../utils/cortinaDeArranque';
import { cargarConReintento } from '../../utils/lazyWithRetry';
import customToast from '../../utils/toast';
import SiFallaNada from '../ui/SiFallaNada';

// Solo se descarga cuando puede salir: no pesa en el arranque ni en lo de la
// cuenta. A mano y no con `lazy`, y ANTES de abrirse: con `lazy` la pantalla
// quedaba abierta sin nada pintado mientras bajaba, y lo que se abriera
// entretanto se quedaba debajo (revisión del 8 dic 2026)
const descargaElDialogo = () =>
  cargarConReintento(() => import('./DialogoDeAvisos'));

/** Lo que espera, con todo a favor, antes de salir: que la pantalla se pinte. */
export const ESPERA_ANTES_DE_PREGUNTAR_MS = 1000;

// Lo que ya tapa la pantalla: un diálogo de la aplicación o la cortina del
// arranque. Encima de eso no se pone
const DIALOGO_ABIERTO = '[role="dialog"][aria-modal="true"]';
const hayAlgoDelante = () =>
  laCortinaSiguePuesta() ||
  globalThis.document.querySelector(DIALOGO_ABIERTO) !== null;

// La categoría de sus migas en Sentry: qué pasó, sin datos de la cuenta
const MIGA = 'avisos.alAbrir';

// Las cuentas que ya contestaron en esta carga: una vez, aunque el
// aplazamiento no se pueda guardar o esto se vuelva a montar
const yaPreguntadas = new Set();

/** Solo para las pruebas: la lista vive en el módulo. */
export const olvidaLasPreguntasDeEstaCarga = () => yaPreguntadas.clear();

/**
 * Al abrir la app con sesión, la pantalla que explica los avisos y lanza la
 * pregunta del sistema (web ADR-019, sobre ADR-018; Agustín, 8 dic 2026). Va
 * con lo que corre por detrás con sesión (`CuentaEnSegundoPlano`).
 *
 * Sale una vez, dentro de la app con el plugin, con la sesión confirmada, el
 * permiso del sistema sin preguntar, sin «apagados» ni «Ahora no» en los
 * últimos 30 días (`utils/preguntaDeAvisosAlAbrir`). No en las páginas
 * públicas, de entrar, de un solo uso ni en la anotación: espera a que el
 * usuario llegue a otra. Tampoco encima de otro diálogo ni de la cortina del
 * arranque: espera a que se cierren. Y no sale de golpe: espera un segundo
 * con todo a favor.
 */
const PreguntaDeAvisosAlAbrir = () => {
  // `ready`: la configuración no suspende y `feed` se carga aparte; sin sus
  // textos la pantalla saldría vacía (CodeRabbit)
  const { t, ready } = useTranslation('feed');
  const { sinConfirmar } = useAuth();
  const { pathname } = useLocation();
  const {
    disponible,
    cuenta,
    permiso,
    eleccion,
    aplazada,
    ocupado,
    activa,
    aplaza,
  } = useAvisosDelMovil();
  const [abiertaPara, setAbiertaPara] = useState(null);
  // El diálogo ya descargado, dentro de un objeto (un componente en el estado
  // se tomaría por una función que actualiza)
  const [dialogo, setDialogo] = useState(null);
  const abierta = abiertaPara !== null && abiertaPara === cuenta;
  // Un segundo toque antes de cerrarse no vuelve a preguntar
  const contestada = useRef(false);

  // Si hace falta preguntar AHORA: todas las condiciones, también con la
  // pantalla ya abierta. La cuenta solo cuenta como preguntada al contestar
  // (segunda revisión, 8 dic 2026): abierta y sin respuesta —se cerró la
  // sesión, cambió la ruta— vuelve en otra ocasión
  const haceFalta = debePreguntarAlAbrir({
    disponible,
    cuenta,
    confirmada: !sinConfirmar,
    permiso,
    eleccion,
    aplazada: aplazada || laPreguntaSinRespuestaEstaAplazada(cuenta),
    yaPreguntada: yaPreguntadas.has(cuenta),
    ruta: pathname,
  });

  // Abierta y ya no hace falta (permiso dado en Ajustes, avisos apagados, la
  // ruta pasa a la anotación): se quita sin contestar ni aplazar. Ajustado
  // durante el pintado, como documenta React, y sin tocar nada de fuera
  if (abierta && !haceFalta) setAbiertaPara(null);
  // Con un «Activar» en curso (la tarjeta, el interruptor) no se abre: se
  // espera a que acabe (CodeRabbit)
  const candidata = haceFalta && !abierta && !ocupado;

  useEffect(() => {
    if (!candidata || dialogo) return undefined;
    let vivo = true;
    // Sin cobertura no sale; se vuelve a probar en la próxima ocasión
    descargaElDialogo().then(
      (modulo) => {
        if (vivo) setDialogo({ Componente: modulo.default });
      },
      () => {},
    );
    return () => {
      vivo = false;
    };
  }, [candidata, dialogo]);

  const lista = candidata && dialogo !== null && ready;
  useEffect(() => {
    if (!lista) return undefined;
    let plazo = null;
    // Con algo delante se espera; sin nada, empieza la espera (una sola)
    const mira = () => {
      if (hayAlgoDelante()) {
        globalThis.clearTimeout(plazo);
        plazo = null;
      } else if (plazo === null) {
        plazo = globalThis.setTimeout(abre, ESPERA_ANTES_DE_PREGUNTAR_MS);
      }
    };
    // Al disparar se mira otra vez: si algo se puso delante sin que el vigía
    // lo viera, se vuelve a esperar
    const abre = () => {
      plazo = null;
      if (hayAlgoDelante()) return;
      contestada.current = false;
      anotaUnaMiga(MIGA, 'mostrada');
      setAbiertaPara(cuenta);
    };
    // Los diálogos y la cortina entran y salen del documento, o pasan a modal
    // por un atributo: solo se mira mientras se está esperando
    const vigia = new globalThis.MutationObserver(mira);
    vigia.observe(globalThis.document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-modal', 'role', 'open'],
    });
    mira();
    return () => {
      vigia.disconnect();
      globalThis.clearTimeout(plazo);
    };
  }, [lista, cuenta]);

  if (!abierta || !dialogo) return null;

  const responde = () => {
    if (contestada.current) return false;
    contestada.current = true;
    yaPreguntadas.add(cuenta);
    setAbiertaPara(null);
    return true;
  };

  // El mismo «Activar» de la tarjeta: pregunta al sistema y guarda el token.
  // Denegado no dice nada más: la tarjeta y el perfil ya llevan a Ajustes. Sin
  // respuesta del sistema (`fallo`), 7 días sin salir: si no, saldría en cada
  // arranque
  const alContinuar = async () => {
    if (!responde()) return;
    // Ya hay una activación en curso: esa contesta; aquí no se pregunta otra vez
    if (ocupado) return;
    const resultado = await activa();
    anotaUnaMiga(MIGA, 'continuar', { resultado });
    if (resultado === 'activados') customToast.success(t('avisos.activados'));
    else if (resultado === 'fallo') {
      aplazaTrasUnaPreguntaSinRespuesta(cuenta);
      customToast.error(t('avisos.fallo'));
    }
  };

  // «Ahora no», Escape y tocar fuera: el «Ahora no» de la tarjeta, 30 días
  const alAplazar = () => {
    if (!responde()) return;
    anotaUnaMiga(MIGA, 'ahoraNo');
    aplaza();
  };

  return (
    <SiFallaNada>
      <dialogo.Componente alContinuar={alContinuar} alAplazar={alAplazar} />
    </SiFallaNada>
  );
};

export default PreguntaDeAvisosAlAbrir;
