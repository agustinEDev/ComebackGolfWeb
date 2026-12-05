import User from '../../domain/entities/User.js';
import IUserRepository from '../../domain/repositories/IUserRepository.js';
import apiRequest, { segmento } from '../http/api.js';
import { AccountDeletionResult } from '../../domain/value_objects/AccountDeletionResult.js';
import { MAXIMO_DEL_NUMERO_DEL_ICONO } from '../../domain/services/tokenDeAvisos.js';

class ApiUserRepository extends IUserRepository {
  constructor() {
    super(); // Llama al constructor de la clase base
    // httpOnly cookies manejan la autenticación automáticamente
  }

  /**
   * @override
   */
  async getById() {
    // OJO: no cumple el contrato de la interfaz (`getById(id)`): devuelve SIEMPRE
    // el usuario de la sesión (current-user, por la cookie), sea cual sea el id
    // que se pase. Vale porque su único uso —actualizar el hándicap RFEG desde el
    // perfil— pasa el id del propio usuario; otro uso necesitaría un endpoint
    // por id
    const data = await apiRequest('/api/v1/auth/current-user');

    const userEntity = new User(data);

    return userEntity; // Mapeamos el DTO de la API a nuestra entidad de dominio
  }

  /**
   * @override
   */
  async update(userId, updateData) {
    // El payload ahora es directamente los datos a actualizar, mapeados al formato de la API
    const payload = {};

    // Solo agregar campos que están presentes en updateData
    if (updateData.firstName !== undefined) {
      payload.first_name = updateData.firstName;
    }
    if (updateData.lastName !== undefined) {
      payload.last_name = updateData.lastName;
    }
    if (updateData.countryCode !== undefined) {
      // Convertir a snake_case para la API
      // Si countryCode es null, se envía null (permitir limpiar la nacionalidad)
      payload.country_code = updateData.countryCode;
    }
    if (updateData.gender !== undefined) {
      payload.gender = updateData.gender;
    }
    if (updateData.alias !== undefined) {
      // La cadena vacia BORRA el alias y devuelve al nombre real; `null` no,
      // que para la API significa "no lo toques" igual que en el resto de
      // campos de este endpoint (BE #239). Por eso se envia tal cual llega
      payload.alias = updateData.alias;
    }

    const data = await apiRequest('/api/v1/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });

    // La API devuelve el usuario completo con los cambios aplicados
    return new User(data.user);
  }

  /**
   * @override
   */
  async updateSecurity(userId, securityData) {
    const payload = {}; // Iniciar payload vacío y añadir propiedades condicionalmente

    if (securityData.current_password) {
      payload.current_password = securityData.current_password.getValue();
    }

    if (securityData.new_password) {
      payload.new_password = securityData.new_password.getValue();
      // La API puede esperar confirm_password si se actualiza new_password
      if (securityData.confirm_password) {
        payload.confirm_password = securityData.confirm_password;
      }
    }

    // Si existe new_email, extraer su valor
    if (securityData.new_email) {
      payload.new_email = securityData.new_email.getValue();
    }

    const data = await apiRequest('/api/v1/users/security', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });

    return new User(data.user);
  }

  /**
   * @override
   */
  async getUserRoles(competitionId) {
    const data = await apiRequest(
      `/api/v1/users/me/roles/${segmento(competitionId)}`,
    );

    return {
      is_admin: data.is_admin,
      is_creator: data.is_creator,
      is_player: data.is_player,
    };
  }

  /**
   * @override
   * POST /api/v1/users/me/accept-terms, sin cuerpo. Devuelve el mismo usuario
   * que /auth/current-user. Esta ruta está exenta del 403 de Términos.
   */
  async acceptTerms() {
    // El DTO tal cual, sin construir la entidad: lo usa la sesión compartida,
    // que guarda lo que dice el backend (con la entidad se perdería
    // `is_admin`), y el constructor de `User` podría lanzar con una aceptación
    // perfectamente buena
    return apiRequest('/api/v1/users/me/accept-terms', { method: 'POST' });
  }

  /**
   * @override
   * El correo nuevo pendiente, confirmado con el token de su enlace (BE #749).
   */
  async confirmEmailChange(token) {
    return apiRequest('/api/v1/users/me/email-change/confirm', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  }

  /**
   * @override
   * El correo nuevo pendiente, anulado (BE #749).
   */
  async cancelEmailChange() {
    return apiRequest('/api/v1/users/me/email-change', { method: 'DELETE' });
  }

  /**
   * @override
   * POST /api/v1/users/me/deletion-code, sin cuerpo: 202 y el código va al correo.
   */
  async requestAccountDeletionCode() {
    await apiRequest('/api/v1/users/me/deletion-code', { method: 'POST' });
  }

  /**
   * @override
   * POST /api/v1/users/me/delete con `{password}` o `{code}`. Un 401 con la
   * contraseña mal no se refresca ni se repite (`RUTAS_CON_CONTRASENA_ACTUAL`).
   */
  async deleteOwnAccount(credencial) {
    const data = await apiRequest('/api/v1/users/me/delete', {
      method: 'POST',
      body: JSON.stringify(credencial),
    });
    // Desde el 2 dic 2026 la API solo responde «deleted» (anonimizada al
    // momento); lo que no se puede eliminar llega como 409. Cualquier otra cosa
    // es un fallo: no se le dice a nadie que su cuenta se eliminó sin saberlo
    if (data?.result === AccountDeletionResult.DELETED)
      return AccountDeletionResult.DELETED;
    throw new Error(
      `Unexpected account deletion result: ${String(data?.result)}`,
    );
  }

  /**
   * @override
   * POST /api/v1/users/{id}/report: el motivo y, si lo hay, el texto.
   */
  async reportUser(userId, { reason, details = null }) {
    const texto = typeof details === 'string' ? details.trim() : '';
    await apiRequest(`/api/v1/users/${segmento(userId)}/report`, {
      method: 'POST',
      body: JSON.stringify(texto ? { reason, details: texto } : { reason }),
    });
  }

  /**
   * @override
   * Uses GET /api/v1/users/search-autocomplete?query=... for partial name matching.
   */
  async searchUsers(query) {
    const data = await apiRequest(
      `/api/v1/users/search-autocomplete?query=${encodeURIComponent(query)}`,
    );

    return (data.users || []).map((user) => {
      // El backend manda nombre y apellidos ya separados. Antes se partía
      // `full_name` por el primer espacio, que daba "Ana" / "García Pérez" bien
      // pero rompía con nombres compuestos: "María José García" se quedaba con
      // "María" y "José García" de apellidos.
      const fullName = user.full_name || '';
      const spaceIndex = fullName.indexOf(' ');

      return {
        id: user.user_id,
        firstName:
          user.first_name ??
          (spaceIndex > 0 ? fullName.substring(0, spaceIndex) : fullName),
        lastName:
          user.last_name ??
          (spaceIndex > 0 ? fullName.substring(spaceIndex + 1) : ''),
        // Los dos, y a propósito (BE #239): esta lista es la única pantalla
        // que enseña alias y nombre real juntos, porque ahora se puede buscar
        // por alias y hace falta saber cuál de los dos «Chuchi» es cuál
        alias: user.alias ?? null,
        displayName: user.display_name || null,
        countryCode: null,
      };
    });
  }
  /**
   * @override
   * PATCH /api/v1/users/me/preferences (ADR-064): solo lo que se manda.
   * @param {{language?: string, timeZone?: string}} [preferencias]
   */
  async updatePreferences({ language, timeZone } = {}) {
    const body = {
      ...(language ? { language } : {}),
      ...(timeZone ? { time_zone: timeZone } : {}),
    };
    const data = await apiRequest('/api/v1/users/me/preferences', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return {
      language: data?.language ?? null,
      timeZone: data?.time_zone ?? null,
    };
  }

  /**
   * @override
   * PUT /api/v1/users/me/push-token (ADR-063). El dispositivo es el de la
   * sesión: no va en el cuerpo. El entorno de APNs, solo en iOS.
   */
  async registerPushToken({ platform, token, apnsEnvironment = null }) {
    await apiRequest('/api/v1/users/me/push-token', {
      method: 'PUT',
      body: JSON.stringify({
        platform,
        token,
        ...(platform === 'IOS' && apnsEnvironment
          ? { apns_environment: apnsEnvironment }
          : {}),
      }),
    });
  }

  /**
   * @override
   * DELETE /api/v1/users/me/push-token (ADR-063).
   */
  async deletePushToken() {
    await apiRequest('/api/v1/users/me/push-token', { method: 'DELETE' });
  }

  /**
   * @override
   * GET /api/v1/users/me/badge (ADR-063): `{count}` de 0 a 99.
   */
  async getBadge() {
    const data = await apiRequest('/api/v1/users/me/badge');
    const n = data?.count;
    if (!Number.isInteger(n) || n < 0) {
      throw new Error('Unexpected badge response');
    }
    return Math.min(n, MAXIMO_DEL_NUMERO_DEL_ICONO);
  }
}

export default ApiUserRepository;
