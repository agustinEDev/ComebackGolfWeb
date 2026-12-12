import { describe, it, expect, vi } from 'vitest';
import { textoDeYaAnotados } from './textoDeYaAnotados';

// Aviso suave (Agustín, 12 dic) de los golpes guardados que no entraron porque
// el hoyo ya tenía golpe: con el jugador y el hoyo; varios, en uno solo
const t = (clave, opciones) =>
  opciones ? `${clave}(${JSON.stringify(opciones)})` : clave;
const jugadores = [
  { participantId: 'user-3', name: 'Dani' },
  { participantId: 'user-1', name: 'Ana' },
];

describe('textoDeYaAnotados', () => {
  it('uno, con el nombre de quien tiene ahora el hueco', () => {
    expect(
      textoDeYaAnotados(
        t,
        [{ holeNumber: 5, participantIds: ['user-3', 'slot-dani'] }],
        jugadores,
        'es',
      ),
    ).toBe('scoring.alreadyScored.one({"hole":5,"name":"Dani"})');
  });

  it('si el primero no está, el siguiente id que sí', () => {
    expect(
      textoDeYaAnotados(
        t,
        [{ holeNumber: 5, participantIds: ['nadie', 'user-1'] }],
        jugadores,
        'es',
      ),
    ).toBe('scoring.alreadyScored.one({"hole":5,"name":"Ana"})');
  });

  it('uno sin nadie a quien nombrar', () => {
    expect(
      textoDeYaAnotados(
        t,
        [{ holeNumber: 5, participantIds: ['nadie'] }],
        jugadores,
        'es',
      ),
    ).toBe('scoring.alreadyScored.oneNoName({"hole":5})');
  });

  it('varios, en un solo aviso con la lista', () => {
    expect(
      textoDeYaAnotados(
        t,
        [
          { holeNumber: 5, participantIds: ['user-3'] },
          { holeNumber: 6, participantIds: ['nadie'] },
        ],
        jugadores,
        'es',
      ),
    ).toBe(
      'scoring.alreadyScored.several({"list":"scoring.alreadyScored.item({\\"hole\\":5,\\"name\\":\\"Dani\\"}) y scoring.alreadyScored.itemNoName({\\"hole\\":6})"})',
    );
  });

  it('sin Intl.ListFormat o con un idioma mal escrito, la lista sale igual', () => {
    const lista = [
      { holeNumber: 5, participantIds: ['user-3'] },
      { holeNumber: 6, participantIds: ['user-1'] },
    ];
    const conComas =
      'scoring.alreadyScored.several({"list":"scoring.alreadyScored.item({\\"hole\\":5,\\"name\\":\\"Dani\\"}) y scoring.alreadyScored.item({\\"hole\\":6,\\"name\\":\\"Ana\\"})"})';
    expect(textoDeYaAnotados(t, lista, jugadores, 'es_ES')).toBe(conComas);
    vi.spyOn(Intl, 'ListFormat', 'get').mockReturnValue(undefined);
    try {
      expect(textoDeYaAnotados(t, lista, jugadores, 'es')).toBe(conComas);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('un jugador con nombre null no se nombra', () => {
    expect(
      textoDeYaAnotados(
        t,
        [{ holeNumber: 5, participantIds: ['user-9'] }],
        [{ participantId: 'user-9', name: null }],
        'es',
      ),
    ).toBe('scoring.alreadyScored.oneNoName({"hole":5})');
  });

  it('sin nada, nada', () => {
    expect(textoDeYaAnotados(t, [], jugadores, 'es')).toBeNull();
  });
});
