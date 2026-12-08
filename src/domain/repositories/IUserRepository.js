/** @typedef {import('../value_objects/Email').default} Email */
/** @typedef {import('../value_objects/Password').default} Password */
/** @typedef {import('../entities/User').default} User */

class IUserRepository {
  /**
   * Obtiene un usuario por su ID.
   * @param {string} id - El ID del usuario.
   * @returns {Promise<User|null>} El objeto User si se encuentra, o null.
   */
  async getById(id) {
    throw new Error('Method not implemented: getById');
  }

  /**
   * Actualiza la información de un usuario.
   * @param {string} userId - El ID del usuario a actualizar.
   * @param {Object} updateData - Un objeto con los campos a actualizar.
   * @returns {Promise<import('../entities/User').default>} El objeto User actualizado.
   */
  async update(userId, updateData) {
    throw new Error('Method not implemented: update');
  }

  /**
   * Actualiza la información de seguridad de un usuario (ej. email, contraseña).
   * @param {string} userId - El ID del usuario a actualizar.
   * @param {Object} securityData - Datos de seguridad (ej. { current_password?, new_password?, new_email? }).
   * @param {Password} [securityData.current_password] - La contraseña actual como Value Object (opcional).
   * @param {Password} [securityData.new_password] - La nueva contraseña como Value Object (opcional).
   * @param {Email} [securityData.new_email] - El nuevo email como Value Object (opcional).
   * @returns {Promise<import('../entities/User').default>} El objeto User actualizado.
   */
  async updateSecurity(userId, securityData) {
    throw new Error('Method not implemented: updateSecurity');
  }

  /**
   * Obtiene los roles de un usuario en una competición específica.
   * @param {string} competitionId - El ID de la competición.
   * @returns {Promise<{is_admin: boolean, is_creator: boolean, is_player: boolean}>} Objeto con los roles del usuario.
   */
  async getUserRoles(competitionId) {
    throw new Error('Method not implemented: getUserRoles');
  }

  /**
   * Searches for registered users by name or email.
   * @param {string} query - Search query (min 2 characters).
   * @returns {Promise<Array<{id: string, firstName: string, lastName: string, email: string, countryCode: string|null}>>}
   */
  async searchUsers(query) {
    throw new Error('Method not implemented: searchUsers');
  }

  /**
   * Acepta la versión vigente de los Términos para el usuario de la sesión.
   * Idempotente: aceptarla dos veces no falla.
   * @returns {Promise<Object>} El usuario ya con la aceptación, tal como lo
   *   devuelve el backend: es con lo que se siembra la sesión compartida
   */
  async acceptTerms() {
    throw new Error('Method not implemented: acceptTerms');
  }

  /**
   * Confirma el correo nuevo pendiente con el token de su enlace (BE #749).
   * Solo con la sesión de la cuenta.
   * @param {string} _token
   * @returns {Promise<Object>} El usuario, tal como lo devuelve el backend
   */
  async confirmEmailChange(_token) {
    throw new Error('Method not implemented: confirmEmailChange');
  }

  /**
   * Anula el correo nuevo pendiente (BE #749).
   * @returns {Promise<Object>} El usuario, tal como lo devuelve el backend
   */
  async cancelEmailChange() {
    throw new Error('Method not implemented: cancelEmailChange');
  }

  /**
   * Pide el código para eliminar la cuenta propia (1 dic 2026): lo manda el
   * backend al correo de la cuenta. Solo para una cuenta sin contraseña.
   * @returns {Promise<void>}
   */
  async requestAccountDeletionCode() {
    throw new Error('Method not implemented: requestAccountDeletionCode');
  }

  /**
   * Elimina la cuenta propia, con la contraseña o con el código (1 dic 2026).
   * La respuesta borra las cookies de la sesión.
   * @param {{password?: string, code?: string}} _credencial Una de las dos
   * @returns {Promise<'deleted'>} Siempre eliminada (anonimizada al momento);
   *   si está en algo que no ha terminado, rechaza con el 409 de la API
   */
  async deleteOwnAccount(_credencial) {
    throw new Error('Method not implemented: deleteOwnAccount');
  }

  /**
   * Denuncia a otro jugador (1 dic 2026).
   * @param {string} _userId
   * @param {{reason: string, details?: string|null}} _denuncia
   * @returns {Promise<void>}
   */
  async reportUser(_userId, _denuncia) {
    throw new Error('Method not implemented: reportUser');
  }
  /**
   * El idioma y la zona horaria de la cuenta (API ADR-064). Lo que no se manda
   * se queda como está.
   * @param {{language?: 'es'|'en', timeZone?: string}} _preferencias
   * @returns {Promise<{language: string|null, timeZone: string|null}>} Las dos,
   *   como quedan
   */
  async updatePreferences(_preferencias) {
    throw new Error('Method not implemented: updatePreferences');
  }

  /**
   * Guarda el token de avisos del dispositivo de la sesión (API ADR-063).
   * @param {{platform: 'IOS'|'ANDROID', token: string, apnsEnvironment?: 'production'|'sandbox'|null}} _token
   * @returns {Promise<void>}
   */
  async registerPushToken(_token) {
    throw new Error('Method not implemented: registerPushToken');
  }

  /**
   * Quita el token de avisos del dispositivo de la sesión (API ADR-063).
   * @returns {Promise<void>}
   */
  async deletePushToken() {
    throw new Error('Method not implemented: deletePushToken');
  }

  /**
   * El número del icono de la app: de 0 a 99 (API ADR-063).
   * @returns {Promise<number>}
   */
  async getBadge() {
    throw new Error('Method not implemented: getBadge');
  }
}

export default IUserRepository;
