import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { instanteEnTexto } from '../../utils/instanteDeLaApi';

// «mar, 15 dic, 18:30»: el día y la hora de este dispositivo
const FORMATO_DE_LA_FECHA = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
};

/**
 * «Reabrir partida» en la pestaña Anotar de la partida terminada (web #146;
 * API ADR-065), con su línea «Puedes reabrirla hasta el {fecha} ({n} veces
 * más)». Solo aquí: no en «Mis partidas rápidas». Sin estado: si se ofrece y
 * qué pasa al tocarlo lo lleva `useReaperturaDeLaRapida`, en la página, y el
 * aviso lo pinta `DialogoDeReabrirRapida`.
 *
 * @param {{
 *   t: Function,
 *   idioma?: string,
 *   reapertura: ReturnType<typeof import('../../hooks/useReaperturaDeLaRapida').useReaperturaDeLaRapida>,
 * }} props
 */
const ReabrirPartidaRapida = ({ t, idioma, reapertura }) => {
  if (!reapertura?.visible) return null;
  const { hasta, quedan, abre } = reapertura;
  const fecha = hasta
    ? instanteEnTexto(hasta, idioma, FORMATO_DE_LA_FECHA)
    : null;

  return (
    <div className="flex flex-col gap-2">
      <button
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
            : t('scoring.reopen.untilTimes', { date: fecha, count: quedan })}
        </p>
      )}
    </div>
  );
};

export default ReabrirPartidaRapida;
