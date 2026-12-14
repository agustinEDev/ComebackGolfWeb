/**
 * Lo que comparten los casos de uso del creador del enlace: su repositorio,
 * obligatorio, y el id del enlace, que tiene que venir.
 */
/**
 * @param {string} nombre
 * @param {{inviteLinkRepository?: Object}} [dependencias]
 */
export const repositorioDe = (nombre, { inviteLinkRepository } = {}) => {
  if (!inviteLinkRepository) {
    throw new Error(`${nombre} requires inviteLinkRepository`);
  }
  return inviteLinkRepository;
};

/** @param {unknown} linkId */
export const exigeElId = (linkId) => {
  if (!linkId || typeof linkId !== 'string') {
    throw new Error('linkId is required');
  }
};
