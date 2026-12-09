import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import feedEs from '../../i18n/locales/es/feed.json';
import feedEn from '../../i18n/locales/en/feed.json';
import ActivityEventCard from './ActivityEventCard';

/**
 * El aviso «X ha reabierto la partida» (web #146; API ADR-065). Llega a cada
 * jugador con cuenta (SELF): el autor del evento es quien lo recibe, y el
 * creador viene en el payload (`player_id`, `player_name`).
 *
 *   caso                                  | frase                                              | debajo
 *   --------------------------------------|----------------------------------------------------|----------------------------------------
 *   A1 con el campo                       | «Pedro ha reabierto la partida en El Saler»        | «Los resultados vuelven cuando se termine»
 *   A2 sin course_name, con el campo id   | el nombre del campo que ya se conoce               |
 *   A3 sin campo                          | «Pedro ha reabierto vuestra partida rápida»        |
 *   A4 sin nombre del creador             | «Un jugador ha reabierto…»                         |
 *   A5 en inglés                          | «Pedro has reopened the match at El Saler» / «…your quick match» | «Results come back once it's finished»
 *   A6 tocarla                            | /quick-matches/{id}/scoring                        |
 *   A7 sin el id de la partida            | no lleva a ningún sitio                            |
 */
vi.mock('../ui/Avatar', () => ({
  default: ({ userId }) => <div data-testid={`avatar-${userId}`} />,
}));

// Jueves 22 de octubre de 2026, 18:00
const AHORA = new Date(2026, 9, 22, 18, 0);
const YO = 'me';

const AUTORES = {
  me: { id: 'me', displayName: 'Agus' },
  u2: { id: 'u2', displayName: 'Pedro' },
  u3: { id: 'u3', displayName: 'Xavi' },
};
const CAMPOS = { c1: 'El Saler' };

const instancias = {};
beforeAll(async () => {
  for (const lng of ['es', 'en']) {
    const i = i18next.createInstance();
    await i.use(initReactI18next).init({
      lng,
      fallbackLng: 'es',
      ns: ['feed'],
      defaultNS: 'feed',
      resources: { es: { feed: feedEs }, en: { feed: feedEn } },
      interpolation: { escapeValue: false },
    });
    instancias[lng] = i;
  }
});

const evento = (overrides = {}) => ({
  id: 'e1',
  userId: YO,
  type: 'QUICK_MATCH_REOPENED',
  occurredAt: new Date(2026, 9, 22, 12, 0),
  publishedAt: new Date(2026, 9, 22, 17, 55),
  payload: {},
  sourceMatchId: 'm1',
  groupKey: 'g1',
  ...overrides,
});

const tarjeta = (eventos, overrides = {}) => {
  const lista = Array.isArray(eventos) ? eventos : [eventos];
  return {
    clave: lista[0].groupKey || lista[0].id,
    tipo: lista[0].type,
    autorId: lista[0].userId,
    eventos: lista,
    instante: lista[0].publishedAt,
    nueva: false,
    ...overrides,
  };
};

const pinta = (
  t,
  { lng = 'es', autores = AUTORES, campos = CAMPOS, ahora = AHORA } = {},
) =>
  render(
    <I18nextProvider i18n={instancias[lng]}>
      <MemoryRouter>
        <ActivityEventCard
          tarjeta={t}
          autores={autores}
          campos={campos}
          yoId={YO}
          ahora={ahora}
        />
      </MemoryRouter>
    </I18nextProvider>,
  );

const frase = () => screen.getByTestId('frase-tarjeta').textContent;
const enlaceDeLaTarjeta = () => screen.queryByTestId('enlace-tarjeta');

const reabierta = (payload = {}, extra = {}) =>
  tarjeta(
    evento({
      id: 'r1',
      groupKey: null,
      payload: {
        golf_course_id: 'c1',
        course_name: 'El Saler',
        player_id: 'u2',
        player_name: 'Pedro',
        reopened_at: '2026-10-22T17:55:00+00:00',
        ...payload,
      },
      ...extra,
    }),
  );

const debajo = () => screen.getByTestId('frase-tarjeta').nextElementSibling;

describe('ActivityEventCard — partida rápida reabierta', () => {
  it('A1: con el campo, quién y dónde, y que los resultados vuelven al terminarla', () => {
    pinta(reabierta());

    expect(frase()).toBe('Pedro ha reabierto la partida en El Saler');
    expect(debajo()).toHaveTextContent(
      'Los resultados vuelven cuando se termine',
    );
  });

  it('A2: sin course_name, el nombre del campo que ya se conoce', () => {
    pinta(reabierta({ course_name: undefined }));

    expect(frase()).toBe('Pedro ha reabierto la partida en El Saler');
  });

  it('A3: sin campo, «vuestra partida rápida»', () => {
    pinta(reabierta({ course_name: undefined, golf_course_id: undefined }));

    expect(frase()).toBe('Pedro ha reabierto vuestra partida rápida');
  });

  it('A4: sin el nombre del creador, «Un jugador»', () => {
    pinta(reabierta({ player_name: undefined }));

    expect(frase()).toBe('Un jugador ha reabierto la partida en El Saler');
  });

  it('A5: en inglés', () => {
    pinta(reabierta(), { lng: 'en' });
    expect(frase()).toBe('Pedro has reopened the match at El Saler');
    expect(debajo()).toHaveTextContent("Results come back once it's finished");
  });

  it('A5b: en inglés, sin campo', () => {
    pinta(reabierta({ course_name: undefined, golf_course_id: undefined }), {
      lng: 'en',
    });
    expect(frase()).toBe('Pedro has reopened your quick match');
  });

  it('A6: tocarla abre la partida', () => {
    pinta(reabierta());

    expect(enlaceDeLaTarjeta()).toHaveAttribute(
      'href',
      '/quick-matches/m1/scoring',
    );
  });

  it('A7: sin el id de la partida no lleva a ningún sitio', () => {
    pinta(reabierta({}, { sourceMatchId: null }));

    expect(enlaceDeLaTarjeta()).toBeNull();
  });
});
