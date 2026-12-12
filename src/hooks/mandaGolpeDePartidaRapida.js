import {
  submitQuickMatchHoleScoreUseCase,
  submitQuickMatchProxyHoleScoreUseCase,
} from '../composition';
import { yaTeniaGolpe } from '../utils/politicaDeLaCola';

/**
 * La hora a la que se anotó un golpe guardado, en ISO y UTC con `Z`, o `null`
 * si no la tiene (lo guardado por la versión anterior) o no es una fecha.
 */
export const horaParaElServidor = (anotadoEn) => {
  if (typeof anotadoEn !== 'number' || !Number.isFinite(anotadoEn)) return null;
  const fecha = new Date(anotadoEn);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
};

/**
 * Manda un golpe de partida rápida, propio o por delegación, con la hora a la
 * que se anotó si la hay (API #164). La comparten el envío directo y el
 * vaciado de la cola: un hueco que cambia de manos entre anotar y enviar se
 * trata igual por los dos caminos.
 *
 * Devuelve el golpe que contestó el servidor, que puede no ser el enviado (el
 * hoyo ya lo tenía y lo anotado sin cobertura no pisa nada), o `null` si el
 * servidor dice que ese hoyo ya tenía golpe (409 `HOLE_ALREADY_SCORED`): no
 * hay nada que reintentar ni que dar por perdido.
 */
export const mandaGolpeDePartidaRapida = async ({
  quickMatchId,
  holeNumber,
  participantId,
  score,
  esPropio,
  anotadoEn,
}) => {
  const annotatedAt = horaParaElServidor(anotadoEn);
  const conHora = annotatedAt ? [{ annotatedAt }] : [];
  try {
    return esPropio
      ? await submitQuickMatchHoleScoreUseCase.execute(
          quickMatchId,
          holeNumber,
          score,
          ...conHora,
        )
      : await submitQuickMatchProxyHoleScoreUseCase.execute(
          quickMatchId,
          participantId,
          holeNumber,
          score,
          ...conHora,
        );
  } catch (err) {
    if (yaTeniaGolpe(err)) return null;
    throw err;
  }
};
