import IHandicapRepository from '../../domain/repositories/IHandicapRepository.js';
import User from '../../domain/entities/User.js';
import { fichaFederativa } from '../../domain/value_objects/FichaFederativa.js';
import apiRequest from '../http/api.js';

class ApiHandicapRepository extends IHandicapRepository {
  constructor() {
    super();
    // httpOnly cookies manejan la autenticación automáticamente
  }

  /**
   * @override
   */
  async updateManual(userId, handicap) {
    const payload = {
      user_id: userId,
      handicap: handicap,
    };

    const data = await apiRequest('/api/v1/handicaps/update-manual', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    return new User(data);
  }

  /**
   * @override
   */
  async updateFromRfeg(userId) {
    const payload = {
      user_id: userId,
    };

    const data = await apiRequest('/api/v1/handicaps/update', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    return new User(data);
  }

  /**
   * @override
   */
  async refreshMine() {
    const data = await apiRequest('/api/v1/handicaps/refresh-mine', {
      method: 'POST',
    });

    return {
      needsHandicap: data.needs_handicap,
      handicap: data.handicap ?? null,
      // Una API anterior a la ficha (23 dic 2026) no lo manda: null, «no se sabe»
      rfegRecordPending:
        typeof data.rfeg_record_pending === 'boolean'
          ? data.rfeg_record_pending
          : null,
    };
  }

  /**
   * @override
   */
  async listRfegCandidates() {
    const data = await apiRequest('/api/v1/handicaps/rfeg-candidates');
    const fichas = Array.isArray(data?.candidates) ? data.candidates : [];
    return fichas.map(fichaFederativa).filter(Boolean);
  }

  /**
   * @override
   */
  async confirmRfegRecord(licence) {
    const data = await apiRequest('/api/v1/handicaps/rfeg-record', {
      method: 'POST',
      body: JSON.stringify({ licence }),
    });
    return new User(data);
  }

  /**
   * @override
   */
  async unlinkRfegRecord() {
    const data = await apiRequest('/api/v1/handicaps/rfeg-record', {
      method: 'DELETE',
    });
    return new User(data);
  }

  /**
   * @override
   */
  async declareNotFederated() {
    const data = await apiRequest('/api/v1/handicaps/not-federated', {
      method: 'POST',
    });
    return new User(data);
  }
}

export default ApiHandicapRepository;
