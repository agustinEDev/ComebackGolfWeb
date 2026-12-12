import {
  submitQuickMatchHoleScoreUseCase,
  submitQuickMatchProxyHoleScoreUseCase,
} from '../composition';

/**
 * Si el servidor no la ha dejado entrar porque ese hoyo ya tenía golpe
 * (API #164): lo anotado sin cobertura a un hueco que cambió de manos solo
 * rellena hoyos vacíos. Vive aquí, su único uso, y no en `politicaDeLaCola`,
 * que va en el arranque. No es un golpe perdido —el hoyo está anotado— ni se
 * arregla reintentando: sale de la cola sin aviso y se pinta el que hay.
 */
export const yaTeniaGolpe = (error) =>
  (error?.status ?? error?.response?.status) === 409 &&
  (error?.errorCode ?? error?.response?.data?.error_code) ===
    'HOLE_ALREADY_SCORED';

/**
 * La hora a la que se anotó un golpe guardado, en ISO y UTC con `Z`, o `null`
 * si no la tiene (lo guardado por la versión anterior), no es una fecha o su
 * año cae fuera de 2000-2100. Con `null` no se manda `annotated_at`.
 */
export const horaParaElServidor = (anotadoEn) => {
  if (typeof anotadoEn !== 'number' || !Number.isFinite(anotadoEn)) return null;
  const fecha = new Date(anotadoEn);
  const año = fecha.getUTCFullYear();
  // Como la API (422 fuera de 2000-2100): una hora así es un reloj roto, y el
  // golpe sale sin ella antes que rechazado
  if (Number.isNaN(año) || año < 2000 || año > 2100) return null;
  return fecha.toISOString();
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
  const conHora = { annotatedAt: horaParaElServidor(anotadoEn) };
  try {
    return esPropio
      ? await submitQuickMatchHoleScoreUseCase.execute(
          quickMatchId,
          holeNumber,
          score,
          conHora,
        )
      : await submitQuickMatchProxyHoleScoreUseCase.execute(
          quickMatchId,
          participantId,
          holeNumber,
          score,
          conHora,
        );
  } catch (err) {
    if (yaTeniaGolpe(err)) return null;
    throw err;
  }
};

/**
 * Si lo que contestó el servidor dice que el hoyo ya tenía golpe y se quedó
 * ese (API #164): el 409 (`null`) o un 200 con otro número. Comparar el número
 * vale porque la API guarda el golpe tal cual llega (1-15, o null para la
 * raya) y nunca lo normaliza (`guardar_el_golpe`, sin tope ni conversión). Para el aviso suave
 * «El hoyo 5 de Dani ya estaba anotado» (Agustín, 12 dic), con los ids con los
 * que nombrarle: el de quien lo tiene ahora y el que se anotó (el del hueco).
 * Lo que entró tal cual, o una respuesta sin número, `null`.
 */
export const loQueYaEstaba = ({ golpe, holeNumber, participantId, score }) => {
  const otroNumero =
    golpe != null && golpe.score !== undefined && golpe.score !== score;
  if (golpe !== null && !otroNumero) return null;
  return {
    holeNumber,
    participantIds: [
      ...new Set([golpe?.participantId, participantId].filter(Boolean)),
    ],
  };
};
