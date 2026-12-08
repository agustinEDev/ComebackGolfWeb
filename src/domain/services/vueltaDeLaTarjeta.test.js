import { describe, it, expect } from 'vitest';
import { vueltaDeLaTarjeta } from './vueltaDeLaTarjeta';

/**
 * «Tu vuelta» en la tarjeta propia de un torneo (Agustín, 8 dic 2026, opción
 * a): la de la ronda que se ve, calculada en la web como en la partida rápida.
 * Casos T* del informe.
 */
const HOYOS = Array.from({ length: 18 }, (_, i) => i + 1);
// Par 4 en todos; índice = número de hoyo
const tarjeta = HOYOS.map((n) => ({ holeNumber: n, par: 4, strokeIndex: n }));

const golpe = (userId, extra) => ({
  userId,
  ownScore: null,
  ownSubmitted: false,
  markerScore: null,
  markerSubmitted: false,
  strokesReceivedThisHole: 0,
  ...extra,
});

// La vista de la Ryder: 'yo' con 1 de juego (golpe en el hoyo 1), y en el
// partido no recibe ninguno (el rival es de más hándicap)
const ryder = ({
  matchFormat = 'SINGLES',
  propios = {},
  playingHandicap = 1,
} = {}) => ({
  matchFormat,
  players: [
    { userId: 'yo', playingHandicap, holeCard: tarjeta },
    { userId: 'rival', playingHandicap: 20, holeCard: tarjeta },
  ],
  holes: tarjeta,
  scores: HOYOS.map((n) => ({
    holeNumber: n,
    playerScores: [
      golpe('yo', propios[n] ?? {}),
      golpe('rival', { strokesReceivedThisHole: 1 }),
    ],
  })),
});

// La vista de stroke play: sin índice; los golpes recibidos por hoyo
const strokePlay = ({ tournamentType = 'STABLEFORD', propios = {} } = {}) => ({
  matchFormat: null,
  strokePlay: { tournamentType },
  players: [
    {
      userId: 'yo',
      playingHandicap: 1,
      holeCard: HOYOS.map((n) => ({
        holeNumber: n,
        par: 4,
        strokeIndex: null,
      })),
    },
  ],
  holes: HOYOS.map((n) => ({ holeNumber: n, par: 4, strokeIndex: null })),
  scores: HOYOS.map((n) => ({
    holeNumber: n,
    playerScores: [
      golpe('yo', {
        strokesReceivedThisHole: n === 1 ? 1 : 0,
        ...(propios[n] ?? {}),
      }),
    ],
  })),
});

const escrito = (score) => ({ ownScore: score, ownSubmitted: true });
const vuelta = (scoringView, extra = {}) =>
  vueltaDeLaTarjeta({ scoringView, userId: 'yo', ...extra })?.toParLabel ??
  null;

describe('vueltaDeLaTarjeta', () => {
  it('T1: stroke play Stableford, par 4, recibe 1, escribe 9: +2', () => {
    expect(vuelta(strokePlay({ propios: { 1: escrito(9) } }))).toBe('+2');
  });

  it('T2: stroke play Medal, lo mismo: +4', () => {
    expect(
      vuelta(
        strokePlay({ tournamentType: 'MEDAL', propios: { 1: escrito(9) } }),
      ),
    ).toBe('+4');
  });

  it('T3: Ryder: con SU hándicap de juego (golpe en el 1), no el del partido; con tope', () => {
    expect(vuelta(ryder({ propios: { 1: escrito(5) } }))).toBe('PAR');
    expect(vuelta(ryder({ propios: { 1: escrito(9) } }))).toBe('+2');
  });

  // Revisión (8 dic 2026, Agustín = A): en el fourball de la Ryder el
  // `playing_handicap` que manda la API es el DIFERENCIAL del partido, no el
  // suyo: no hay con qué calcular su vuelta, así que no sale
  it('T4: Ryder fourball: nada (la API manda el diferencial, no su hándicap)', () => {
    expect(
      vuelta(ryder({ matchFormat: 'FOURBALL', propios: { 1: escrito(5) } })),
    ).toBeNull();
  });

  it('T4b: Ryder sin formato conocido: nada', () => {
    expect(
      vuelta(ryder({ matchFormat: null, propios: { 1: escrito(5) } })),
    ).toBeNull();
  });

  it('T5: Ryder foursomes: nada (una bola por bando)', () => {
    expect(
      vuelta(ryder({ matchFormat: 'FOURSOMES', propios: { 1: escrito(5) } })),
    ).toBeNull();
  });

  it('T6: quien mira no juega (organizador): nada', () => {
    expect(
      vueltaDeLaTarjeta({
        scoringView: ryder({ propios: { 1: escrito(5) } }),
        userId: 'otro',
      }),
    ).toBeNull();
  });

  it('T6b: la de quien mira, con SU hándicap de juego (el rival, 20)', () => {
    const vista = ryder();
    vista.scores[0].playerScores[1] = golpe('rival', escrito(6));
    // 20 de juego: dos golpes en el índice 1, 6 brutos son 4 netos: PAR
    expect(vuelta(vista, { userId: 'rival' })).toBe('PAR');
  });

  it('T7: sin hoyos propios anotados: nada', () => {
    expect(vuelta(ryder())).toBeNull();
  });

  it('T8: la raya (enviada sin número): +2', () => {
    expect(
      vuelta(
        strokePlay({ propios: { 1: { ownScore: null, ownSubmitted: true } } }),
      ),
    ).toBe('+2');
  });

  it('T9: lo que solo anotó el marcador no es su vuelta', () => {
    expect(
      vuelta(
        strokePlay({
          propios: { 1: { markerScore: 4, markerSubmitted: true } },
        }),
      ),
    ).toBeNull();
  });

  it('T10: cuenta los golpes que se le pasan (los de la cola de este móvil)', () => {
    const vista = ryder();
    const visibles = vista.scores.map((s) =>
      s.holeNumber === 2
        ? {
            ...s,
            playerScores: [golpe('yo', escrito(3)), s.playerScores[1]],
          }
        : s,
    );
    expect(vuelta(vista, { scores: visibles })).toBe('-1');
  });

  it('T11: Ryder sin hándicap de juego: nada (no se inventa)', () => {
    expect(
      vuelta(ryder({ playingHandicap: null, propios: { 1: escrito(5) } })),
    ).toBeNull();
  });

  it('T12: sin vista, nada', () => {
    expect(vueltaDeLaTarjeta({ scoringView: null, userId: 'yo' })).toBeNull();
  });

  it('T13: varios hoyos, por ronda: suma los de esta vista', () => {
    expect(
      vuelta(
        strokePlay({
          propios: { 1: escrito(4), 2: escrito(5), 3: escrito(3) },
        }),
      ),
    ).toBe('-1');
  });
});
