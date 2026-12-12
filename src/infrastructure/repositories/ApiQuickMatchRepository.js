import IQuickMatchRepository from '../../domain/repositories/IQuickMatchRepository';
import QuickMatchMapper from '../mappers/QuickMatchMapper';
import apiRequest from '../http/api.js';
import { TOPE_DE_ANOTAR_MS } from './topeDeAnotar';
import { segmento } from '../http/api';
import { PlayModeType } from '../../domain/value_objects/HandicapSettings';

/**
 * ApiQuickMatchRepository - REST API implementation
 *
 * Endpoints:
 * - POST   /api/v1/quick-matches/start
 * - POST   /api/v1/quick-matches/{id}/complete
 * - POST   /api/v1/quick-matches/{id}/cancel
 * - POST   /api/v1/quick-matches/{id}/reopen
 * - POST   /api/v1/quick-matches/{id}/holes/{n}/score
 * - POST   /api/v1/quick-matches/{id}/participants/{participantId}/holes/{n}/score
 * - GET    /api/v1/quick-matches/{id}
 * - GET    /api/v1/quick-matches/me
 */
// El cuerpo de anotar un hoyo: con la hora a la que se anotó solo si la hay
// (API #164). Lo guardado por la versión anterior no la tiene y sale como antes
const cuerpoDelGolpe = (score, annotatedAt) =>
  annotatedAt ? { score, annotated_at: annotatedAt } : { score };

class ApiQuickMatchRepository extends IQuickMatchRepository {
  constructor() {
    super();
  }

  #buildQueryString(filters) {
    const params = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        params.append(key, value);
      }
    });

    const queryString = params.toString();
    return queryString ? `?${queryString}` : '';
  }

  /**
   * Crea la partida con todo el borrador del asistente y la inicia en una
   * sola petición (FE #848). Los jugadores van en el orden en que se añadieron.
   */
  async createAndStart(peticion) {
    const apiData = await apiRequest('/api/v1/quick-matches/start', {
      method: 'POST',
      body: JSON.stringify({
        quick_match_id: peticion.quickMatchId,
        golf_course_id: peticion.golfCourseId,
        match_format: peticion.matchFormat ?? null,
        scoring_format: peticion.scoringFormat ?? null,
        name: peticion.name ?? null,
        allowance_percentage: peticion.allowancePercentage ?? null,
        play_mode: peticion.playMode ?? PlayModeType.HANDICAP,
        creator_tee_color: peticion.creatorTeeColor ?? null,
        creator_tee_gender: peticion.creatorTeeGender ?? null,
        creator_handicap: peticion.creatorHandicap ?? null,
        participants: (peticion.participants ?? []).map((p) =>
          p.kind === 'FRIEND'
            ? {
                kind: 'FRIEND',
                friend_user_id: p.friendUserId,
                handicap: p.handicap ?? null,
                team: p.team ?? null,
                tee_color: p.teeColor ?? null,
                tee_gender: p.teeGender ?? null,
              }
            : {
                kind: 'GUEST',
                first_name: p.firstName,
                last_name: p.lastName,
                handicap: p.handicap ?? null,
                team: p.team ?? null,
                tee_color: p.teeColor ?? null,
                tee_gender: p.teeGender ?? null,
                // Un hueco para el enlace (ADR-066): basta el nombre
                ...(p.reservedForLink && { reserved_for_link: true }),
              },
        ),
        scorer_user_ids: peticion.scorerUserIds,
      }),
    });

    return QuickMatchMapper.toDomain(apiData);
  }

  async complete(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/complete`,
      {
        method: 'POST',
        topeMs: TOPE_DE_ANOTAR_MS,
      },
    );

    return QuickMatchMapper.toDomain(apiData);
  }

  async cancel(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/cancel`,
      {
        method: 'POST',
      },
    );

    return QuickMatchMapper.toDomain(apiData);
  }

  // Como cancelar, sin el tope de anotar: no se manda desde el hoyo con prisa,
  // y sin cobertura no se guarda para después (web #146)
  async reopen(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/reopen`,
      {
        method: 'POST',
      },
    );

    return QuickMatchMapper.toDomain(apiData);
  }

  async hide(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/hide`,
      {
        method: 'POST',
      },
    );

    return QuickMatchMapper.toDomain(apiData);
  }

  // El ojo: la partida deja de contar en las estadísticas de quien llama, pero
  // sigue en su historial. Es otra marca distinta de `hide`, que sí la quita de
  // la lista y no tiene vuelta atrás desde la aplicación.
  async excludeFromStats(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/stats-exclusion`,
      {
        method: 'POST',
      },
    );

    return QuickMatchMapper.toDomain(apiData);
  }

  async includeInStats(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/stats-exclusion`,
      {
        method: 'DELETE',
      },
    );

    return QuickMatchMapper.toDomain(apiData);
  }

  /**
   * @param {any} quickMatchId
   * @param {any} holeNumber
   * @param {any} score
   * @param {{ annotatedAt?: string }} [opciones] La hora a la que se anotó
   */
  async submitHoleScore(quickMatchId, holeNumber, score, { annotatedAt } = {}) {
    return await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/holes/${segmento(holeNumber)}/score`,
      {
        method: 'POST',
        body: JSON.stringify(cuerpoDelGolpe(score, annotatedAt)),
        topeMs: TOPE_DE_ANOTAR_MS,
      },
    );
  }

  /**
   * @param {any} quickMatchId
   * @param {any} targetParticipantId
   * @param {any} holeNumber
   * @param {any} score
   * @param {{ annotatedAt?: string }} [opciones] La hora a la que se anotó
   */
  async submitProxyHoleScore(
    quickMatchId,
    targetParticipantId,
    holeNumber,
    score,
    { annotatedAt } = {},
  ) {
    return await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(targetParticipantId)}/holes/${segmento(holeNumber)}/score`,
      {
        method: 'POST',
        body: JSON.stringify(cuerpoDelGolpe(score, annotatedAt)),
        topeMs: TOPE_DE_ANOTAR_MS,
      },
    );
  }

  async get(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}`,
      { topeMs: TOPE_DE_ANOTAR_MS },
    );
    return QuickMatchMapper.toDomain(apiData);
  }

  // La partida terminada de otro, para verla en solo lectura (K). Sin el tope
  // de anotar: aquí no se anota nada
  async getShared(quickMatchId) {
    const apiData = await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/shared`,
    );
    return {
      quickMatch: QuickMatchMapper.toDomain(apiData),
      readOnly: apiData.read_only ?? true,
      viewerIsParticipant: !!apiData.viewer_is_participant,
    };
  }

  async listMine(filters = {}) {
    const apiFilters = {};
    if (filters.status) apiFilters.status = filters.status;
    if (filters.page) apiFilters.page = filters.page;
    if (filters.limit) apiFilters.limit = filters.limit;
    if (filters.golfCourseId) apiFilters.golf_course_id = filters.golfCourseId;

    const queryString = this.#buildQueryString(apiFilters);
    const response = await apiRequest(`/api/v1/quick-matches/me${queryString}`);

    const apiDataArray = response.quick_matches || [];

    return {
      quickMatches: QuickMatchMapper.toDomainMany(apiDataArray),
      totalCount: response.total_count || 0,
      page: response.page || 1,
      limit: response.limit || 20,
    };
  }
}

export default ApiQuickMatchRepository;
