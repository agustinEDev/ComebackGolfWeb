import { useEffect, useId, useRef, useState } from 'react';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import ModalShell from '../ui/ModalShell';
import { reaperturaDeLaRapida } from '../../utils/estadoDeLaAnotacionRapida';
import { claveDeFalloAlReabrir } from '../../utils/textosDePartidaRapida';
import { instanteEnTexto } from '../../utils/instanteDeLaApi';
import { customToast } from '../../utils/toast';

// «mar, 15 dic, 18:30»: el día y la hora de este dispositivo
const FORMATO_DE_LA_FECHA = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
};

/**
 * «Reabrir partida» en la pantalla de la partida terminada (web #146; API
 * ADR-065), con su línea «Puedes reabrirla hasta el {fecha} ({n} veces más)» y
 * su aviso de confirmación. Solo aquí: no en «Mis partidas rápidas».
 *
 * Quién lo ve lo decide el servidor (`canReopen`, ver `reaperturaDeLaRapida`).
 * Reabrir es el `reopenMatch` del hook, gemelo de terminar: aplica el estado
 * en juego y recarga, y la pantalla se queda en Anotar ya editable.
 *
 * Del aviso se sale siempre, también con la petición en vuelo: entonces la
 * salida dice «Cerrar» y que se reabrirá igual, y si falla con el aviso ya
 * cerrado el fallo sale flotando (decisión del 4 oct 2026). Tocar fuera cierra,
 * como Escape (`ModalShell`).
 *
 * @param {Object} props
 * @param {Function} props.t El de `quickMatch`
 * @param {string} [props.idioma] El de la aplicación, para la fecha
 * @param {Object} props.quickMatch El DTO de la pantalla
 * @param {() => Promise<{ok: boolean, error?: any}>} props.onReabrir
 * @param {() => void} props.onRecargar
 * @param {() => void} [props.onFocoSinBoton] Al cerrarse el aviso con el botón
 *   ya fuera (se reabrió): adónde va el foco, que si no cae al cuerpo
 * @param {Date} [props.ahora] Para los tests
 */
const ReabrirPartidaRapida = ({
  t,
  idioma,
  quickMatch,
  onReabrir,
  onRecargar,
  onFocoSinBoton,
  ahora,
}) => {
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [claveDelFallo, setClaveDelFallo] = useState(null);
  // Si el aviso sigue abierto cuando llega la respuesta, y si la pantalla
  // sigue ahí: un fallo con el aviso cerrado sale flotando; con la pantalla
  // ya fuera, en ningún sitio
  const abiertoRef = useRef(false);
  const montadoRef = useRef(true);
  const botonRef = useRef(null);
  const estabaAbiertoRef = useRef(false);
  const titulo = useId();
  const explicacion = useId();

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  // Al cerrarse el aviso, `ModalShell` devuelve el foco al botón que lo abrió;
  // si se reabrió, el botón ya no está y el foco caería al cuerpo. Corre
  // después de la limpieza del armazón (es su padre)
  useEffect(() => {
    const seCerro = estabaAbiertoRef.current && !abierto;
    estabaAbiertoRef.current = abierto;
    if (seCerro && !botonRef.current?.isConnected) onFocoSinBoton?.();
  }, [abierto, onFocoSinBoton]);

  const { visible, hasta, quedan } = reaperturaDeLaRapida(
    quickMatch,
    ahora ?? new Date(),
  );
  const fecha = hasta
    ? instanteEnTexto(hasta, idioma, FORMATO_DE_LA_FECHA)
    : null;

  const abre = () => {
    abiertoRef.current = true;
    setClaveDelFallo(null);
    setAbierto(true);
  };
  const cierra = () => {
    abiertoRef.current = false;
    setClaveDelFallo(null);
    setAbierto(false);
  };

  const reabre = async () => {
    if (enviando) return;
    setEnviando(true);
    setClaveDelFallo(null);
    const { ok, error } = (await onReabrir?.()) ?? {};
    if (!montadoRef.current) return;
    setEnviando(false);
    if (ok) {
      cierra();
      return;
    }
    const clave = claveDeFalloAlReabrir(error);
    // Sin cobertura, recargar tampoco llega; y no se guarda para después
    if (clave !== 'scoring.reopen.errors.offline') onRecargar?.();
    // Ya no estaba terminada (doble toque u otro dispositivo): la recarga la
    // trae en juego, y no hay nada que decir
    if (clave === null) {
      cierra();
      return;
    }
    if (abiertoRef.current) setClaveDelFallo(clave);
    else customToast.error(t(clave));
  };

  return (
    <>
      {visible && (
        <div className="flex flex-col gap-2">
          <button
            ref={botonRef}
            type="button"
            onClick={abre}
            data-testid="quick-match-reopen-button"
            className={`w-full px-4 py-2 text-tinta border border-borde rounded-boton text-sm font-medium ${AL_PASAR}`}
          >
            {t('scoring.reopen.button')}
          </button>
          {fecha && (
            <p
              data-testid="quick-match-reopen-until"
              className="text-xs text-tinta-suave text-center"
            >
              {quedan === null
                ? t('scoring.reopen.until', { date: fecha })
                : t('scoring.reopen.untilTimes', {
                    date: fecha,
                    count: quedan,
                  })}
            </p>
          )}
        </div>
      )}

      <ModalShell
        isOpen={abierto}
        onClose={cierra}
        labelledBy={titulo}
        describedBy={explicacion}
        busy={enviando}
        maxWidthClass="max-w-sm"
        testId="quick-match-reopen-dialog"
      >
        <h2 id={titulo} className="text-lg font-semibold text-tinta mb-1">
          {t('scoring.reopen.confirmTitle')}
        </h2>
        <p id={explicacion} className="text-sm text-tinta-suave mb-4">
          {t('scoring.reopen.confirmBody')}
        </p>
        {claveDelFallo && (
          <p role="alert" className="text-sm text-error mb-4">
            {t(claveDelFallo)}
          </p>
        )}
        {enviando && (
          <p className="text-xs text-tinta-suave mb-4">
            {t('scoring.reopen.stillReopens')}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={cierra}
            className={`px-4 py-2 text-sm font-medium text-tinta border border-borde rounded-md ${AL_PASAR}`}
          >
            {enviando ? t('scoring.reopen.close') : t('scoring.reopen.cancel')}
          </button>
          <button
            type="button"
            onClick={reabre}
            disabled={enviando}
            className="px-4 py-2 text-sm font-medium text-sobre-contraste bg-contraste rounded-boton hover:opacity-90 disabled:opacity-50"
          >
            {t('scoring.reopen.confirm')}
          </button>
        </div>
      </ModalShell>
    </>
  );
};

export default ReabrirPartidaRapida;
