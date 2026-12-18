/**
 * Lo que comparten los casos de uso del asistente para invitar por WhatsApp
 * (ADR-067): su repositorio, obligatorio, y los ids, que tienen que venir.
 */

/**
 * @param {string} caso - El nombre del caso de uso, para el error
 * @param {string} nombre - El de la dependencia
 * @param {Object} [dependencias]
 */
export const dependenciaDe = (caso, nombre, dependencias = {}) => {
  const repositorio = dependencias[nombre];
  if (!repositorio) throw new Error(`${caso} requires ${nombre}`);
  return repositorio;
};

/**
 * Lo que la web rechaza antes de mandar nada: no se hizo (`noSeHizo`), así
 * que el asistente no intenta deshacerlo en el servidor.
 */
export class WizardSlotValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WizardSlotValidationError';
    this.noSeHizo = true;
  }
}

/**
 * @param {unknown} valor
 * @param {string} nombre
 */
export const exige = (valor, nombre) => {
  if (!valor || typeof valor !== 'string')
    throw new WizardSlotValidationError(`${nombre} is required`);
};
