/**
 * Lo que la app usa NADA MÁS ABRIRSE, antes de entrar en ninguna pantalla: cerrar
 * la sesión, vigilar que el dispositivo sigue autorizado, el número de novedades
 * de Actividad, la lista de «Torneos» y vaciar las colas de lo que se anotó sin
 * cobertura (golpes, muestras y reportes de hoyos).
 *
 * `composition/index` crea más de doscientos casos de uso y se descargaba
 * entero con el arranque: 63 KB en gzip para usar ocho (22 dic 2026). Aquí van
 * esos ocho, con sus repositorios y sus colas; `composition/index` los importa
 * de aquí, así que de cada uno hay UNA sola copia, y lo demás lo descarga la
 * pantalla que lo necesita.
 *
 * Quien se carga con el arranque importa de aquí, no de `composition/index`
 * (lo vigila `src/arranqueSinGeometriaDelMapa.test.js`).
 */
// La respuesta de la interfaz al transporte, registrada antes que los
// repositorios que lo usan (infrastructure/http/interfazDelTransporte)
import './interfazDelTransporte';
import i18next from 'i18next';
import ApiAuthRepository from '../infrastructure/repositories/ApiAuthRepository';
import ApiCompetitionRepository from '../infrastructure/repositories/ApiCompetitionRepository';
import ApiDeviceRepository from '../infrastructure/repositories/ApiDeviceRepository';
import ApiGolfCourseRepository from '../infrastructure/repositories/ApiGolfCourseRepository';
import ApiScoringRepository from '../infrastructure/repositories/ApiScoringRepository';
import ApiSocialFeedRepository from '../infrastructure/repositories/ApiSocialFeedRepository';
import ApiTeeGroupScoringRepository from '../infrastructure/repositories/ApiTeeGroupScoringRepository';
import LocalStorageHoleReportStore from '../infrastructure/repositories/LocalStorageHoleReportStore';
import LocalStorageHoleSampleStore from '../infrastructure/repositories/LocalStorageHoleSampleStore';
import LogoutUseCase from '../application/use_cases/user/LogoutUseCase';
import CheckDeviceStatusUseCase from '../application/use_cases/device/CheckDeviceStatusUseCase';
import GetFeedUnseenCountUseCase from '../application/use_cases/social/GetFeedUnseenCountUseCase';
import ListUserCompetitionsUseCase from '../application/use_cases/competition/ListUserCompetitionsUseCase';
import SubmitHoleScoreUseCase from '../application/use_cases/scoring/SubmitHoleScoreUseCase';
import SendPendingHoleReportsUseCase from '../application/use_cases/golf_course/SendPendingHoleReportsUseCase';
import SendPendingHoleSamplesUseCase from '../application/use_cases/golf_course/SendPendingHoleSamplesUseCase';
import { crearRecienEnviadas } from '../application/use_cases/golf_course/recienEnviadas';
import { captureError } from '../utils/sentryHelpers';

// --- Repositorios ---
// El alta lleva el idioma en que se ve la web (API ADR-064, web ADR-018)
export const apiAuthRepository = new ApiAuthRepository({
  idiomaDeLaInterfaz: () => i18next.resolvedLanguage || i18next.language,
});
export const apiCompetitionRepository = new ApiCompetitionRepository();
export const apiDeviceRepository = new ApiDeviceRepository();
export const apiGolfCourseRepository = new ApiGolfCourseRepository();
export const apiScoringRepository = new ApiScoringRepository();
export const apiSocialFeedRepository = new ApiSocialFeedRepository();
export const apiTeeGroupScoringRepository = new ApiTeeGroupScoringRepository();

// --- Las colas del móvil de los mapas de hoyos, compartidas con quien marca ---
// Las muestras de hoyo, anónimas (BE #532, marcado por par): a la cola del
// móvil antes de nada y se envían cuando haya cobertura, sin decir nada al
// jugador. Lo que el servidor no quiere es un fallo nuestro: a Sentry
export const holeSampleStore = new LocalStorageHoleSampleStore();
export const reportarFalloDeMuestra = (error, contexto) =>
  captureError(error, {
    tags: { modulo: 'muestras-de-hoyos' },
    extra: contexto,
  });
// Las que van de camino, compartidas: la cola de fondo no manda otra vez la que está saliendo
export const muestrasEnVuelo = new Set();
// Las que llegaron y el resumen aún no trae: se siguen viendo en el mapa
export const muestrasRecienEnviadas = crearRecienEnviadas();
export const holeReportStore = new LocalStorageHoleReportStore();
export const reportarFalloDeReporte = (error, contexto) =>
  captureError(error, {
    tags: { modulo: 'reportes-de-hoyos' },
    extra: contexto,
  });
export const reportesEnVuelo = new Set();

// --- Casos de uso ---
export const logoutUseCase = new LogoutUseCase({
  authRepository: apiAuthRepository,
});
export const checkDeviceStatusUseCase = new CheckDeviceStatusUseCase({
  deviceRepository: apiDeviceRepository,
});
export const getFeedUnseenCountUseCase = new GetFeedUnseenCountUseCase({
  socialFeedRepository: apiSocialFeedRepository,
});
export const listUserCompetitionsUseCase = new ListUserCompetitionsUseCase({
  competitionRepository: apiCompetitionRepository,
});
export const submitHoleScoreUseCase = new SubmitHoleScoreUseCase({
  scoringRepository: apiScoringRepository,
});
export const submitTeeGroupHoleScoreUseCase = new SubmitHoleScoreUseCase({
  scoringRepository: apiTeeGroupScoringRepository,
});
export const sendPendingHoleSamplesUseCase = new SendPendingHoleSamplesUseCase({
  golfCourseRepository: apiGolfCourseRepository,
  holeSampleStore,
  reportarFallo: reportarFalloDeMuestra,
  enVuelo: muestrasEnVuelo,
  recienEnviadas: muestrasRecienEnviadas,
});
export const sendPendingHoleReportsUseCase = new SendPendingHoleReportsUseCase({
  golfCourseRepository: apiGolfCourseRepository,
  holeReportStore,
  reportarFallo: reportarFalloDeReporte,
  enVuelo: reportesEnVuelo,
});
