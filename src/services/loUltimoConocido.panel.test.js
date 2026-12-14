import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  recuerdaElPanel,
  elUltimoPanel,
  olvidaLoDeEstaCuenta,
  abreLoGuardadoParaLaCuenta,
  olvidaTodo,
  seSabeQueNoHayProximos,
  olvidaQueNoHayProximos,
} from './loUltimoConocido';
import PlayerStats from '../domain/entities/PlayerStats';
import { fechaLocal } from '../utils/fechaLocal';
import RecentMatch from '../domain/entities/RecentMatch';

/**
 * LA TABLA G — lo último que se vio del panel (Agustín, 14 nov 2026).
 *
 * Para pintar el panel al entrar sin esperar a sus cuatro peticiones. Se guarda
 * en el móvil, por cuenta, con el hándicap y las cifras que se veían (Agustín lo
 * pidió así el mismo día).
 *
 *   caso                                  | qué pasa
 *   --------------------------------------|----------------------------------------
 *   G1 se guarda y se lee                 | vuelve, de esa cuenta
 *   G2 lo pide otra cuenta                | nada
 *   G3 las partes llegan por separado     | se juntan si son de la misma cuenta
 *   G4 lo que no hace falta               | no se guarda (solo id, nombre, estado)
 *   G9 las cifras y el hándicap           | se guardan sus valores, sin diferenciales
 *   G10 las partidas son entidades        | se guardan sus valores y se pueden rehacer
 *   G11 lo guardado es de otra versión    | no se usa
 *   G12 elementos sin id                  | se descartan
 *   G13 cifras que no son números         | se descartan
 *   G14 una cifra que no vino             | no vuelve como null (la entidad pone la suya)
 *   G15 una partida con una fecha imposible | no revienta ni guarda nada a medias
 *   G16 una parte en null                 | se borra esa parte
 *   G17 una partida con un campo de otro tipo | se descarta (pintarla tumbaría el panel)
 *   G18 una competición con un campo de otro tipo | se descarta
 *   G19 «no hay próximos» (FE #1152)     | se guarda y vuelve, solo para esa cuenta
 *   G20 la marca en null o de otro tipo   | no se sabe (null borra; sin poner, se queda)
 *   G21 últimas partidas guardadas vacías | vuelven vacías: el servidor dijo «ninguna»
 *   G22 partidas guardadas que no se pueden leer | null, no «ninguna» (FE #1152)
 *   G23 «no hay próximos» de otro día o sin fecha | no se sabe: solo vale el día que se guardó
 *   G25 un valor no válido para la marca      | no le pone la fecha de hoy a una vieja
 *   G26 lo guardado de la marca               | un solo campo, `sinProximosEl`
 *   G27 competiciones guardadas que no se pueden leer | null, no «0 torneos»
 *   G28 lo mismo otra vez                     | no se reescribe
 *   G29 algo que puede dar un partido         | se borra «no hay próximos», y nada más
 *   G5 se cierra la sesión                | se borra y no se reescribe
 *   G6 el móvil no tiene sitio            | no se guarda y no revienta
 *   G7 lo guardado está roto              | nada
 */
describe('loUltimoConocido, el panel', () => {
  let guardado;

  beforeEach(() => {
    guardado = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
      setItem: (k, v) => guardado.set(k, String(v)),
      removeItem: (k) => guardado.delete(k),
    });
    olvidaTodo();
  });

  const competicion = (n, extra = {}) => ({
    id: `c-${n}`,
    name: `Liga ${n}`,
    status: 'ACTIVE',
    ...extra,
  });
  const partida = (n) => ({
    id: `p-${n}`,
    golfCourseName: 'El Saler',
    stablefordPoints: 30,
  });

  it('G1: lo guardado vuelve, para esa cuenta', () => {
    const guardo = recuerdaElPanel('u-1', {
      competiciones: [competicion(1)],
      ultimasPartidas: [partida(1)],
    });

    expect(guardo).toBe(true);
    expect(elUltimoPanel('u-1')).toEqual({
      competiciones: [competicion(1)],
      ultimasPartidas: [partida(1)],
      estadisticas: null,
    });
  });

  // Una tarjeta reducida (API, 12 dic 2026) se recuerda como tal: si no, al
  // volver contaría como torneo suyo. Lo guardado antes no las tiene (con la web
  // anterior una reducida no llegaba a la lista), así que sin el campo es entera
  it('G30: guarda que es reducida, y lo de antes sin el campo es entera', () => {
    recuerdaElPanel('u-1', {
      competiciones: [competicion(1, { limited: true }), competicion(2)],
    });
    expect(elUltimoPanel('u-1').competiciones).toEqual([
      competicion(1, { limited: true }),
      competicion(2),
    ]);
  });

  it('G31: una marca de reducida que no es un sí o un no se descarta', () => {
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({
        v: 1,
        usuarioId: 'u-1',
        competiciones: [competicion(1, { limited: 'si' }), competicion(2)],
      }),
    );
    expect(elUltimoPanel('u-1').competiciones).toEqual([competicion(2)]);
  });

  it('G1b: sin nada guardado, nada', () => {
    expect(elUltimoPanel('u-1')).toBeNull();
  });

  it('G2: lo de una cuenta no lo ve otra', () => {
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });

    expect(elUltimoPanel('u-2')).toBeNull();
    expect(elUltimoPanel(null)).toBeNull();
  });

  it('#3: guarda de quién es cada competición (creatorId, isCreator)', () => {
    recuerdaElPanel('u-1', {
      competiciones: [
        competicion(1, { creatorId: 'u-1', isCreator: true, location: 'x' }),
      ],
    });
    expect(elUltimoPanel('u-1').competiciones).toEqual([
      competicion(1, { creatorId: 'u-1', isCreator: true }),
    ]);
  });

  it('G3: las partes se juntan si son de la misma cuenta', () => {
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });
    recuerdaElPanel('u-1', { ultimasPartidas: [partida(1)] });

    expect(elUltimoPanel('u-1')).toEqual({
      competiciones: [competicion(1)],
      ultimasPartidas: [partida(1)],
      estadisticas: null,
    });
  });

  it('G3b: lo nuevo de una parte sustituye a lo viejo de esa parte', () => {
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });
    recuerdaElPanel('u-1', { competiciones: [competicion(2)] });

    expect(elUltimoPanel('u-1').competiciones).toEqual([competicion(2)]);
  });

  it('G3c: una parte de otra cuenta no se junta con la anterior', () => {
    recuerdaElPanel('u-1', {
      competiciones: [competicion(1)],
      ultimasPartidas: [partida(1)],
    });
    recuerdaElPanel('u-2', { ultimasPartidas: [partida(2)] });

    expect(elUltimoPanel('u-1')).toBeNull();
    expect(elUltimoPanel('u-2')).toEqual({
      competiciones: null,
      ultimasPartidas: [partida(2)],
      estadisticas: null,
    });
  });

  it('G4: de cada competición solo se guarda id, nombre y estado', () => {
    recuerdaElPanel('u-1', {
      competiciones: [
        competicion(1, {
          golf_courses: [{ id: 'g-1' }],
          handicap: 12.3,
          creator: { email: 'a@b.c' },
        }),
      ],
    });

    expect(elUltimoPanel('u-1').competiciones).toEqual([competicion(1)]);
    expect(guardado.get('comebackgolf-ultimo-panel')).not.toMatch(
      /handicap|email|golf_courses/,
    );
  });

  it('G9: las cifras se guardan con sus valores, también el hándicap', () => {
    const cifras = PlayerStats.fromPersistence({
      handicap: 18,
      handicapTrend: -0.2,
      roundsPlayed: 21,
      tournamentsTotal: 8,
      tournamentsActive: 6,
      playingAvg: 18.6,
      roundsWithDifferential: 21,
      differentials: [{ value: 20 }, { value: 19 }],
    });

    recuerdaElPanel('u-1', { estadisticas: cifras });

    const leidas = elUltimoPanel('u-1').estadisticas;
    expect(leidas).toMatchObject({
      handicap: 18,
      handicapTrend: -0.2,
      tournamentsTotal: 8,
      tournamentsActive: 6,
      playingAvg: 18.6,
      roundsWithDifferential: 21,
    });
    // La lista de diferenciales no la enseña el panel
    expect(guardado.get('comebackgolf-ultimo-panel')).not.toMatch(
      /differentials/,
    );
  });

  it('G9b: las cifras se juntan con lo demás de la misma cuenta', () => {
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });
    recuerdaElPanel('u-1', { estadisticas: { playingAvg: 18.6 } });

    expect(elUltimoPanel('u-1').competiciones).toEqual([competicion(1)]);
    expect(elUltimoPanel('u-1').estadisticas.playingAvg).toBe(18.6);
  });

  it('G9c: unas cifras que no son un objeto no se guardan', () => {
    recuerdaElPanel('u-1', { estadisticas: [1, 2] });

    expect(elUltimoPanel('u-1').estadisticas).toBeNull();
  });

  it('G5: al cerrar la sesión se borra y no se vuelve a escribir', () => {
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });

    olvidaLoDeEstaCuenta();
    recuerdaElPanel('u-1', { competiciones: [competicion(2)] });

    expect(elUltimoPanel('u-1')).toBeNull();
    expect(guardado.has('comebackgolf-ultimo-panel')).toBe(false);
  });

  it('G5b: al entrar otra cuenta se puede volver a guardar', () => {
    olvidaLoDeEstaCuenta();
    abreLoGuardadoParaLaCuenta();

    recuerdaElPanel('u-2', { competiciones: [competicion(1)] });

    expect(elUltimoPanel('u-2').competiciones).toEqual([competicion(1)]);
  });

  it('G6: sin sitio en el móvil no se guarda y no revienta', () => {
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };

    let guardo;
    expect(() => {
      guardo = recuerdaElPanel('u-1', { competiciones: [competicion(1)] });
    }).not.toThrow();
    expect(guardo).toBe(false);
    expect(elUltimoPanel('u-1')).toBeNull();
  });

  it.each([
    ['texto que no es JSON', '{roto'],
    ['sin cuenta', JSON.stringify({ competiciones: [] })],
    ['una lista', JSON.stringify([1, 2])],
    [
      'competiciones que no son lista',
      JSON.stringify({ usuarioId: 'u-1', competiciones: 'x' }),
    ],
  ])('G7: lo guardado roto (%s) no se usa', (_, crudo) => {
    guardado.set('comebackgolf-ultimo-panel', crudo);

    const leido = elUltimoPanel('u-1');
    expect(leido === null || leido.competiciones === null).toBe(true);
  });

  it('G10: una partida reciente de verdad se guarda y se puede rehacer', () => {
    const real = RecentMatch.fromPersistence({
      id: 'p-9',
      date: '2026-11-10T09:00:00.000Z',
      golfCourseName: 'El Saler',
      tournamentName: 'Liga',
      stablefordPoints: 34,
      partners: ['Ana'],
    });

    recuerdaElPanel('u-1', { ultimasPartidas: [real] });

    const [leida] = elUltimoPanel('u-1').ultimasPartidas;
    expect(leida).toMatchObject({
      id: 'p-9',
      golfCourseName: 'El Saler',
      tournamentName: 'Liga',
      stablefordPoints: 34,
      partners: ['Ana'],
    });
    const rehecha = RecentMatch.fromPersistence(leida);
    expect(rehecha.isFromTournament()).toBe(real.isFromTournament());
    expect(rehecha.date.toISOString()).toBe('2026-11-10T09:00:00.000Z');
  });

  it('G11: lo guardado con otra versión no se usa', () => {
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({ v: 0, usuarioId: 'u-1', competiciones: [] }),
    );

    expect(elUltimoPanel('u-1')).toBeNull();
  });

  it('G12: los elementos sin id se descartan', () => {
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({
        v: 1,
        usuarioId: 'u-1',
        competiciones: [competicion(1), {}, null, { id: 3 }],
        ultimasPartidas: [{}, partida(1), 'x'],
      }),
    );

    const leido = elUltimoPanel('u-1');
    expect(leido.competiciones).toEqual([competicion(1)]);
    expect(leido.ultimasPartidas).toEqual([partida(1)]);
  });

  it('G13: las cifras que no son números se descartan', () => {
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({
        v: 1,
        usuarioId: 'u-1',
        estadisticas: { handicap: 'x', playingAvg: 18.6, roundsPlayed: null },
      }),
    );

    expect(elUltimoPanel('u-1').estadisticas).toEqual({
      playingAvg: 18.6,
      roundsPlayed: null,
    });
  });

  it('G14: una cifra que no vino no vuelve como null', () => {
    recuerdaElPanel('u-1', { estadisticas: { playingAvg: 18.6 } });

    const rehecha = PlayerStats.fromPersistence(
      elUltimoPanel('u-1').estadisticas,
    );
    expect(rehecha.roundsPlayed).toBe(0);
  });

  it('G15: una fecha imposible no hace reventar al que guarda', () => {
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });
    const rara = RecentMatch.fromPersistence({
      id: 'p-1',
      date: 'no-es-fecha',
    });

    let guardo;
    expect(() => {
      guardo = recuerdaElPanel('u-1', { ultimasPartidas: [rara] });
    }).not.toThrow();
    expect(guardo).toBe(false);
    // Lo de antes sigue como estaba
    expect(elUltimoPanel('u-1').competiciones).toEqual([competicion(1)]);
  });

  it('G16: una parte en null se borra, y las demás siguen', () => {
    recuerdaElPanel('u-1', {
      competiciones: [competicion(1)],
      ultimasPartidas: [partida(1)],
      estadisticas: { playingAvg: 18.6 },
    });

    recuerdaElPanel('u-1', { estadisticas: null, ultimasPartidas: null });

    expect(elUltimoPanel('u-1')).toEqual({
      competiciones: [competicion(1)],
      ultimasPartidas: null,
      estadisticas: null,
    });
  });

  it.each([
    ['un nombre que no es texto', { matchName: { a: 1 } }],
    ['un torneo que no es texto', { tournamentName: 5 }],
    ['un campo que no es texto', { golfCourseName: ['x'] }],
    ['rivales que no son textos', { opponents: [{ name: 'Ana' }] }],
    ['compañeros que no son lista', { partners: 'Ana' }],
    ['hoyos que no son número', { holesPlayed: '9' }],
    ['puntos que no son número', { stablefordPoints: {} }],
    ['un resultado que no es texto', { result: 1 }],
    ['una marca que no es sí o no', { excludedFromStats: 'no' }],
  ])('G17: una partida con %s se descarta', (_, malo) => {
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({
        v: 1,
        usuarioId: 'u-1',
        ultimasPartidas: [{ id: 'p-mala', ...malo }, partida(1)],
      }),
    );

    expect(elUltimoPanel('u-1').ultimasPartidas).toEqual([partida(1)]);
  });

  it('G17b: una partida con todos sus campos bien se queda', () => {
    const buena = {
      id: 'p-2',
      date: '2026-11-10T09:00:00.000Z',
      matchName: 'Viernes',
      tournamentName: null,
      golfCourseName: 'El Saler',
      result: 'WON',
      score: '2&1',
      stablefordPoints: 34,
      totalStrokes: 80,
      holesPlayed: 18,
      partners: ['Ana'],
      opponents: ['Luis', 'Pedro'],
      excludedFromStats: false,
    };
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({ v: 1, usuarioId: 'u-1', ultimasPartidas: [buena] }),
    );

    expect(elUltimoPanel('u-1').ultimasPartidas).toEqual([buena]);
  });

  it.each([
    ['un nombre que no es texto', { name: { a: 1 } }],
    ['un estado que no es texto', { status: 3 }],
  ])('G18: una competición con %s se descarta', (_, malo) => {
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({
        v: 1,
        usuarioId: 'u-1',
        competiciones: [{ id: 'c-mala', ...malo }, competicion(1)],
      }),
    );

    expect(elUltimoPanel('u-1').competiciones).toEqual([competicion(1)]);
  });

  it('G8: sin cuenta no se guarda nada', () => {
    recuerdaElPanel(null, { competiciones: [competicion(1)] });

    expect(guardado.has('comebackgolf-ultimo-panel')).toBe(false);
  });
  it('G19: «no hay próximos» se guarda y vuelve, solo para esa cuenta', () => {
    // Given el servidor dijo que esta cuenta no tiene próximos
    recuerdaElPanel('u-1', { sinProximos: true });

    // When se pregunta por esa cuenta y por otra
    // Then lo sabe esa cuenta y nadie más
    expect(seSabeQueNoHayProximos('u-1')).toBe(true);
    expect(seSabeQueNoHayProximos('u-2')).toBe(false);
    expect(seSabeQueNoHayProximos(null)).toBe(false);
  });

  it('G19b: la marca se queda al guardar otras partes y cambia a false', () => {
    // Given la marca puesta
    recuerdaElPanel('u-1', { sinProximos: true });

    // When llega otra parte sin la marca
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });
    // Then sigue
    expect(seSabeQueNoHayProximos('u-1')).toBe(true);

    // When se ve un próximo
    recuerdaElPanel('u-1', { sinProximos: false });
    // Then ya no
    expect(seSabeQueNoHayProximos('u-1')).toBe(false);
  });

  it('G19c: la marca de otra cuenta no pasa a la nueva', () => {
    // Given la marca de u-1
    recuerdaElPanel('u-1', { sinProximos: true });

    // When guarda u-2
    recuerdaElPanel('u-2', { competiciones: [competicion(1)] });

    // Then u-2 no la hereda
    expect(seSabeQueNoHayProximos('u-2')).toBe(false);
  });

  it.each([
    ['null', null],
    ['un número', 20261116],
    ['un objeto', { dia: 'hoy' }],
  ])('G20: la fecha de la marca guardada como %s no dice nada', (_, valor) => {
    // Given una fecha que no es texto
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({ v: 1, usuarioId: 'u-1', sinProximosEl: valor }),
    );

    // Then no se sabe que no haya
    expect(seSabeQueNoHayProximos('u-1')).toBe(false);
  });

  it('G20b: la marca en null se borra', () => {
    recuerdaElPanel('u-1', { sinProximos: true });

    recuerdaElPanel('u-1', { sinProximos: null });

    expect(seSabeQueNoHayProximos('u-1')).toBe(false);
  });

  it('G21: unas últimas partidas guardadas vacías vuelven vacías', () => {
    // Given el servidor dijo «ninguna»
    recuerdaElPanel('u-1', { ultimasPartidas: [] });

    // Then vuelve la lista vacía, no «no se sabe»
    expect(elUltimoPanel('u-1').ultimasPartidas).toEqual([]);
  });

  it('G22: si ninguna partida guardada se puede leer, no se sabe', () => {
    // Given una lista con partidas que no pasan la lectura
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({
        v: 1,
        usuarioId: 'u-1',
        ultimasPartidas: [{}, { id: 5 }],
      }),
    );

    // Then no es «ninguna»: es que no se sabe
    expect(elUltimoPanel('u-1').ultimasPartidas).toBeNull();
  });
  const ayer = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return fechaLocal(d);
  };

  it('G23: «no hay próximos» guardado hoy vale hoy', () => {
    // Given guardado ahora
    recuerdaElPanel('u-1', { sinProximos: true });

    // Then vale hoy, y no mañana
    expect(seSabeQueNoHayProximos('u-1')).toBe(true);
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    expect(seSabeQueNoHayProximos('u-1', manana)).toBe(false);
  });

  it.each([
    ['de ayer', () => ({ sinProximosEl: ayer() })],
    ['sin el campo (la versión en producción)', () => ({})],
    ['con una fecha que no es texto', () => ({ sinProximosEl: 20261116 })],
  ])('G23b: «no hay próximos» %s no dice nada', (_, fecha) => {
    // Given la marca guardada con esa fecha
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({ v: 1, usuarioId: 'u-1', ...fecha() }),
    );

    // Then no se sabe que no haya
    expect(seSabeQueNoHayProximos('u-1')).toBe(false);
  });

  it('G23c: guardar otra parte no le cambia la fecha a la marca', () => {
    // Given la marca de ayer
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({ v: 1, usuarioId: 'u-1', sinProximosEl: ayer() }),
    );

    // When hoy se guardan las competiciones
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });

    // Then sigue siendo de ayer: no vale
    expect(seSabeQueNoHayProximos('u-1')).toBe(false);
  });

  it('G24: tras un cierre de la cuenta no se guarda la marca', () => {
    // Given un 401/403 borró lo de la cuenta
    olvidaLoDeEstaCuenta();

    // When llega la marca
    recuerdaElPanel('u-1', { sinProximos: true });

    // Then no se guarda
    expect(guardado.has('comebackgolf-ultimo-panel')).toBe(false);
  });
  it.each([
    ['un texto', 'x'],
    ['un número', 1],
  ])(
    'G25: %s como marca no le pone la fecha de hoy a una vieja',
    (_, valor) => {
      // Given la marca de ayer
      guardado.set(
        'comebackgolf-ultimo-panel',
        JSON.stringify({ v: 1, usuarioId: 'u-1', sinProximosEl: ayer() }),
      );

      // When llega un valor que no es sí o no
      recuerdaElPanel('u-1', { sinProximos: valor });

      // Then sigue siendo de ayer
      expect(seSabeQueNoHayProximos('u-1')).toBe(false);
      expect(
        JSON.parse(guardado.get('comebackgolf-ultimo-panel')).sinProximosEl,
      ).toBe(ayer());
    },
  );

  it('G26: la marca se guarda en un solo campo, con el día', () => {
    // When se sabe que no hay
    recuerdaElPanel('u-1', { sinProximos: true });
    const conMarca = JSON.parse(guardado.get('comebackgolf-ultimo-panel'));

    // Then va el día, y nada más
    expect(conMarca.sinProximosEl).toBe(fechaLocal());
    expect('sinProximos' in conMarca).toBe(false);

    // And al saber que hay, el campo queda vacío
    recuerdaElPanel('u-1', { sinProximos: false });
    expect(
      JSON.parse(guardado.get('comebackgolf-ultimo-panel')).sinProximosEl,
    ).toBeNull();
  });

  it('G27: si ninguna competición guardada se puede leer, no se sabe', () => {
    // Given una lista con competiciones que no pasan la lectura
    guardado.set(
      'comebackgolf-ultimo-panel',
      JSON.stringify({
        v: 1,
        usuarioId: 'u-1',
        competiciones: [{}, { id: 3 }, { id: 'c-1', name: 5 }],
      }),
    );

    // Then no es «ninguna» (pintaría «0 torneos»): es que no se sabe
    expect(elUltimoPanel('u-1').competiciones).toBeNull();
  });

  it('G27b: unas competiciones guardadas vacías vuelven vacías', () => {
    recuerdaElPanel('u-1', { competiciones: [] });

    expect(elUltimoPanel('u-1').competiciones).toEqual([]);
  });
  it('G28: la misma marca otra vez no se reescribe', () => {
    // Given hoy ya se sabe que no hay
    recuerdaElPanel('u-1', { sinProximos: true });
    const escribe = vi.spyOn(localStorage, 'setItem');

    // When se vuelve a saber lo mismo
    const guardo = recuerdaElPanel('u-1', { sinProximos: true });

    // Then no se escribe, y se da por guardado
    expect(escribe).not.toHaveBeenCalled();
    expect(guardo).toBe(true);
  });

  it('G28b: si cambia, se escribe', () => {
    // Given hoy ya se sabe que no hay
    recuerdaElPanel('u-1', { sinProximos: true });
    const escribe = vi.spyOn(localStorage, 'setItem');

    // When ahora sí hay
    recuerdaElPanel('u-1', { sinProximos: false });

    // Then se escribe
    expect(escribe).toHaveBeenCalledTimes(1);
  });
  it('G29: olvidar «no hay próximos» la borra y deja lo demás', () => {
    // Given hoy se sabe que no hay, con el resto del panel
    recuerdaElPanel('u-1', {
      competiciones: [competicion(1)],
      sinProximos: true,
    });

    // When se hace algo que puede dar un partido
    olvidaQueNoHayProximos();

    // Then ya no se sabe, y lo demás sigue
    expect(seSabeQueNoHayProximos('u-1')).toBe(false);
    expect(elUltimoPanel('u-1').competiciones).toEqual([competicion(1)]);
  });

  it('G29b: sin marca, olvidar no escribe nada', () => {
    // Given un panel sin la marca
    recuerdaElPanel('u-1', { competiciones: [competicion(1)] });
    const escribe = vi.spyOn(localStorage, 'setItem');

    // When se olvida
    olvidaQueNoHayProximos();

    // Then no se escribe
    expect(escribe).not.toHaveBeenCalled();
  });

  it('G29c: olvidar sin nada guardado ni tras un cierre no crea un panel', () => {
    // Given nada guardado
    olvidaQueNoHayProximos();
    expect(guardado.has('comebackgolf-ultimo-panel')).toBe(false);

    // And tras un cierre de la cuenta, con la marca guardada antes
    recuerdaElPanel('u-1', { sinProximos: true });
    olvidaLoDeEstaCuenta();
    olvidaQueNoHayProximos();
    expect(guardado.has('comebackgolf-ultimo-panel')).toBe(false);
  });

  it('G29d: si el móvil no deja escribir, no revienta', () => {
    recuerdaElPanel('u-1', { sinProximos: true });
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(() => olvidaQueNoHayProximos()).not.toThrow();
  });
});
