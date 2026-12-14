import { listaEnElIdioma } from './listaEnElIdioma';

/**
 * El aviso suave de los golpes guardados que no entraron porque el hoyo ya
 * tenía golpe (API #164; Agustín, 12 dic): «El hoyo 5 de Dani ya estaba
 * anotado: se queda el suyo». Con el jugador y el hoyo; varios, en uno solo.
 * No es un error: el hoyo está anotado.
 *
 * Cada uno trae los ids con los que nombrarle (`loQueYaEstaba`): vale el
 * primero que esté en la partida; si ninguno, sin nombre.
 *
 * @param {(clave: string, opciones?: object) => string} t
 * @param {Array<{holeNumber: number, participantIds: string[]}>} yaAnotados
 * @param {Array<{participantId: string, name?: string}>} [participantes]
 * @param {string} idioma
 * @returns {string|null}
 */
export const textoDeYaAnotados = (t, yaAnotados, participantes, idioma) => {
  if (!yaAnotados?.length) return null;
  const nombreDe = (ids) =>
    ids
      .map((id) => participantes?.find((p) => p.participantId === id)?.name)
      .find((n) => typeof n === 'string' && n.trim() !== '') ?? null;
  const hoyos = yaAnotados.map(({ holeNumber, participantIds }) => ({
    hole: holeNumber,
    name: nombreDe(participantIds),
  }));
  if (hoyos.length === 1) {
    const [{ hole, name }] = hoyos;
    return name
      ? t('scoring.alreadyScored.one', { hole, name })
      : t('scoring.alreadyScored.oneNoName', { hole });
  }
  const partes = hoyos.map(({ hole, name }) =>
    name
      ? t('scoring.alreadyScored.item', { hole, name })
      : t('scoring.alreadyScored.itemNoName', { hole }),
  );
  return t('scoring.alreadyScored.several', {
    list: listaEnElIdioma(partes, idioma),
  });
};
