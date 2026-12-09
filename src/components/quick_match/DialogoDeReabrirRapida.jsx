import { useId } from 'react';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import ModalShell from '../ui/ModalShell';

/**
 * El aviso «¿Reabrir la partida?» de la anotación de partida rápida (web
 * #146). Lo pinta la página, no la pestaña Anotar: su estado y su petición
 * viven en `useReaperturaDeLaRapida`, que sobrevive a cambiar de pestaña.
 *
 * Del aviso se sale siempre, también con la petición en vuelo: entonces la
 * salida dice «Cerrar» y que se reabrirá igual, y si falla con el aviso ya
 * cerrado el fallo sale flotando (decisión del 4 oct 2026). Tocar fuera cierra,
 * como Escape (`ModalShell`).
 *
 * @param {{ t: Function, reapertura: ReturnType<typeof import('../../hooks/useReaperturaDeLaRapida').useReaperturaDeLaRapida> }} props
 */
const DialogoDeReabrirRapida = ({ t, reapertura }) => {
  const { abierto, enviando, vencida, claveDelFallo, cierra, reabre } =
    reapertura;
  // Venció el plazo con el aviso abierto: se dice, y no se ofrece reabrir
  const aviso =
    claveDelFallo ??
    (vencida && !enviando ? 'scoring.reopen.errors.windowClosed' : null);
  const titulo = useId();
  const explicacion = useId();

  return (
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
      {aviso && (
        <p role="alert" className="text-sm text-error mb-4">
          {t(aviso)}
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
          disabled={enviando || vencida}
          className="px-4 py-2 text-sm font-medium text-sobre-contraste bg-contraste rounded-boton hover:opacity-90 disabled:opacity-50"
        >
          {t('scoring.reopen.confirm')}
        </button>
      </div>
    </ModalShell>
  );
};

export default DialogoDeReabrirRapida;
