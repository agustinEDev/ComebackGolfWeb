import IInviteLinkRepository from '../../domain/repositories/IInviteLinkRepository';

// Cuántos personales se piden a la vez: una lista larga no lanza decenas
const A_LA_VEZ = 3;
// Lo que vale uno guardado: si entró (`usedAt`) o se borró, se sabe a los 2 min
const VIDA_MS = 2 * 60 * 1000;

/**
 * Decorador de `IInviteLinkRepository`: los enlaces PERSONALES (ADR-067) se
 * guardan en memoria por destino, dos minutos, y se piden de tres en tres:
 * volver a una pantalla no los vuelve a pedir, y una lista larga no lanza
 * decenas a la vez. Uno que falla se olvida, para volver a pedirlo. El resto,
 * tal cual al repositorio de dentro.
 */
class CachedInviteLinkRepository extends IInviteLinkRepository {
  #dentro;
  #ahora;
  #porDestino = new Map();
  #enEspera = [];
  #enVuelo = 0;

  /**
   * @param {IInviteLinkRepository} dentro
   * @param {{ahora?: () => number}} [opciones] - El reloj, para los tests
   */
  constructor(dentro, { ahora = () => Date.now() } = {}) {
    super();
    this.#dentro = dentro;
    this.#ahora = ahora;
  }

  preview(token) {
    return this.#dentro.preview(token);
  }

  join(token) {
    return this.#dentro.join(token);
  }

  // Sacar otro de uno personal: el nuevo pasa a ser el guardado de su sitio
  rotate(linkId) {
    return this.#dentro.rotate(linkId).then((nuevo) => {
      if (nuevo?.personalFor)
        this.#porDestino.set(
          `${nuevo.targetKind}|${nuevo.targetId}|${nuevo.personalFor}`,
          { promesa: Promise.resolve(nuevo), desde: this.#ahora() },
        );
      return nuevo;
    });
  }

  setApproval(linkId, requiresApproval) {
    return this.#dentro.setApproval(linkId, requiresApproval);
  }

  getMine(targetKind, targetId, personalFor = null) {
    if (!personalFor) return this.#dentro.getMine(targetKind, targetId, null);
    const clave = `${targetKind}|${targetId}|${personalFor}`;
    const guardado = this.#porDestino.get(clave);
    if (guardado && this.#ahora() - guardado.desde < VIDA_MS)
      return guardado.promesa;
    const promesa = this.#enTurno(() =>
      this.#dentro.getMine(targetKind, targetId, personalFor),
    );
    const nuevo = { promesa, desde: this.#ahora() };
    this.#porDestino.set(clave, nuevo);
    promesa.catch(() => {
      if (this.#porDestino.get(clave) === nuevo) this.#porDestino.delete(clave);
    });
    return promesa;
  }

  /**
   * Olvida el de un sitio (al liberarlo, su enlace cambia de estado): el
   * siguiente se vuelve a pedir. Los demás se quedan.
   */
  olvida(targetKind, targetId, personalFor) {
    this.#porDestino.delete(`${targetKind}|${targetId}|${personalFor}`);
  }

  /** Utilidad de los tests: empezar sin nada guardado. */
  clear() {
    this.#porDestino.clear();
  }

  #enTurno(pide) {
    return new Promise((resolve, reject) => {
      const corre = () => {
        this.#enVuelo += 1;
        pide()
          .then(resolve, reject)
          .finally(() => {
            this.#enVuelo -= 1;
            this.#enEspera.shift()?.();
          });
      };
      if (this.#enVuelo < A_LA_VEZ) corre();
      else this.#enEspera.push(corre);
    });
  }
}

export default CachedInviteLinkRepository;
