import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import feedEs from '../../i18n/locales/es/feed.json';
import feedEn from '../../i18n/locales/en/feed.json';
import ActivityEventCard from './ActivityEventCard';
import { armaLaLineaDeActividad } from '../../domain/services/lineaDeActividad';

/**
 * Los avisos del enlace de WhatsApp al creador (W10; ADR-066). Llegan a quien
 * creó el torneo o la partida (SELF); quien entró viene en el payload
 * (`player_id`, `player_name`), y el destino también (`competition_id` o
 * `quick_match_id`): el `sourceMatchId` de estos avisos no es la partida.
 *
 *   caso                                    | frase                                             | lleva a
 *   ----------------------------------------|---------------------------------------------------|---------------------------
 *   L1 se une a un torneo                   | «Juan se ha unido a Copa con tu enlace»           | /competitions/c1
 *   L2 se une a una partida                 | «… a tu partida en El Saler con tu enlace»        | /quick-matches/q1/scoring
 *   L3 partida sin campo                    | «… a tu partida con tu enlace»                    |
 *   L4 ocupa su hueco                       | «Juan ha ocupado su hueco en tu partida en El Saler» | la partida
 *       con el nombre del hueco             | debajo «Era el hueco de Juan P.»                  |
 *   L5 pide entrar                          | «Juan pide entrar en Copa»; debajo apruébalo      | /competitions/c1
 *   L6 varios piden entrar al mismo torneo  | una tarjeta: «Juan y 2 personas más piden…»       |
 *       el mismo día; con uno, «y otra persona» |                                                   |
 *   L6c otro día                            | otra tarjeta                                      |
 *   L7 sin el nombre de quien entra         | «Un jugador …»                                    |
 *   L8 sin el id del destino                | no lleva a ningún sitio                           |
 *   L9 en inglés                            | sus frases                                        |
 *   L10 un id raro en la ruta               | codificado (FE #150)                              |
 */
vi.mock('../ui/Avatar', () => ({
  default: ({ userId }) => <div data-testid={`avatar-${userId}`} />,
}));

const AHORA = new Date(2026, 11, 11, 18, 0);
const YO = 'me';
const AUTORES = { me: { id: 'me', displayName: 'Agus' } };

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

let ids = 0;
const evento = (type, payload = {}, extra = {}) => ({
  id: `e${(ids += 1)}`,
  userId: YO,
  type,
  occurredAt: new Date(2026, 11, 11, 12, 0),
  publishedAt: new Date(2026, 11, 11, 17, 55),
  payload: { player_id: 'u2', player_name: 'Juan', ...payload },
  sourceMatchId: 'derivado-del-enlace',
  groupKey: null,
  ...extra,
});

const tarjetaDe = (...eventos) => {
  const { dias } = armaLaLineaDeActividad({ eventos, ahora: AHORA });
  return dias.flatMap((d) => d.tarjetas);
};

const pinta = (tarjeta, lng = 'es') =>
  render(
    <I18nextProvider i18n={instancias[lng]}>
      <MemoryRouter>
        <ActivityEventCard
          tarjeta={tarjeta}
          autores={AUTORES}
          campos={{}}
          yoId={YO}
          ahora={AHORA}
        />
      </MemoryRouter>
    </I18nextProvider>,
  );

const frase = () => screen.getByTestId('frase-tarjeta').textContent;
const debajo = () => screen.getByTestId('frase-tarjeta').nextElementSibling;
const enlace = () => screen.queryByTestId('enlace-tarjeta');

const AL_TORNEO = { competition_id: 'c1', competition_name: 'Copa' };
const A_LA_PARTIDA = { quick_match_id: 'q1', course_name: 'El Saler' };

describe('ActivityEventCard — avisos del enlace de WhatsApp', () => {
  it('L1: se une a un torneo', () => {
    const [t] = tarjetaDe(evento('INVITE_LINK_JOINED', AL_TORNEO));
    pinta(t);
    expect(frase()).toBe('Juan se ha unido a Copa con tu enlace');
    expect(enlace()).toHaveAttribute('href', '/competitions/c1');
  });

  it('L2: se une a una partida', () => {
    const [t] = tarjetaDe(evento('INVITE_LINK_JOINED', A_LA_PARTIDA));
    pinta(t);
    expect(frase()).toBe(
      'Juan se ha unido a tu partida en El Saler con tu enlace',
    );
    expect(enlace()).toHaveAttribute('href', '/quick-matches/q1/scoring');
  });

  it('L3: partida sin campo', () => {
    const [t] = tarjetaDe(
      evento('INVITE_LINK_JOINED', { quick_match_id: 'q1' }),
    );
    pinta(t);
    expect(frase()).toBe('Juan se ha unido a tu partida con tu enlace');
  });

  it('L4: ocupa su hueco, con el nombre del hueco', () => {
    const [t] = tarjetaDe(
      evento('INVITE_LINK_SLOT_CLAIMED', {
        ...A_LA_PARTIDA,
        slot_name: 'Juan P.',
      }),
    );
    pinta(t);
    expect(frase()).toBe(
      'Juan ha aceptado tu invitación por WhatsApp a tu partida en El Saler',
    );
    expect(debajo().textContent).toBe('Le invitaste como «Juan P.»');
    expect(enlace()).toHaveAttribute('href', '/quick-matches/q1/scoring');
  });

  it('L4b: ocupa su hueco, sin campo ni nombre de hueco', () => {
    const [t] = tarjetaDe(
      evento('INVITE_LINK_SLOT_CLAIMED', { quick_match_id: 'q1' }),
    );
    pinta(t);
    expect(frase()).toBe(
      'Juan ha aceptado tu invitación por WhatsApp a tu partida',
    );
    expect(screen.queryByText(/Le invitaste/)).toBeNull();
  });

  // ADR-067: también en un torneo, por su invitación personal (R12)
  it('L4c: acepta su invitación personal a un torneo', () => {
    const [t] = tarjetaDe(
      evento('INVITE_LINK_SLOT_CLAIMED', { ...AL_TORNEO, slot_name: 'Juan' }),
    );
    pinta(t);
    expect(frase()).toBe('Juan ha aceptado tu invitación por WhatsApp a Copa');
    expect(enlace()).toHaveAttribute('href', '/competitions/c1');
  });

  it('L5: pide entrar en un torneo', () => {
    const [t] = tarjetaDe(evento('INVITE_LINK_ENTRY_REQUESTED', AL_TORNEO));
    pinta(t);
    expect(frase()).toBe('Juan pide entrar en Copa');
    expect(debajo().textContent).toBe('Apruébalo o recházalo en el torneo');
    expect(enlace()).toHaveAttribute('href', '/competitions/c1');
  });

  it('L6: varios piden entrar al mismo torneo, una tarjeta', () => {
    const tarjetas = tarjetaDe(
      evento('INVITE_LINK_ENTRY_REQUESTED', AL_TORNEO, {
        publishedAt: new Date(2026, 11, 11, 17, 58),
      }),
      evento('INVITE_LINK_ENTRY_REQUESTED', {
        ...AL_TORNEO,
        player_id: 'u3',
        player_name: 'Eva',
      }),
      evento('INVITE_LINK_ENTRY_REQUESTED', {
        ...AL_TORNEO,
        player_id: 'u4',
        player_name: 'Luis',
      }),
      evento('INVITE_LINK_ENTRY_REQUESTED', {
        competition_id: 'c2',
        competition_name: 'Liga',
      }),
    );
    expect(tarjetas).toHaveLength(2);
    pinta(tarjetas[0]);
    expect(frase()).toBe('Juan y 2 personas más piden entrar en Copa');
    expect(debajo().textContent).toBe('Apruébalos o recházalos en el torneo');
  });

  it('L6b: con uno más, «y otra persona»', () => {
    const [t] = tarjetaDe(
      evento('INVITE_LINK_ENTRY_REQUESTED', AL_TORNEO),
      evento('INVITE_LINK_ENTRY_REQUESTED', {
        ...AL_TORNEO,
        player_id: 'u3',
        player_name: 'Eva',
      }),
    );
    pinta(t);
    expect(frase()).toBe('Juan y otra persona piden entrar en Copa');
  });

  it('L6c: las de otro día van en otra tarjeta', () => {
    const tarjetas = tarjetaDe(
      evento('INVITE_LINK_ENTRY_REQUESTED', AL_TORNEO),
      evento(
        'INVITE_LINK_ENTRY_REQUESTED',
        { ...AL_TORNEO, player_id: 'u3', player_name: 'Eva' },
        { publishedAt: new Date(2026, 11, 10, 9, 0) },
      ),
    );
    expect(tarjetas).toHaveLength(2);
    pinta(tarjetas[0]);
    expect(frase()).toBe('Juan pide entrar en Copa');
  });

  it('L7: sin el nombre de quien entra, «Un jugador»', () => {
    const [t] = tarjetaDe(
      evento('INVITE_LINK_JOINED', { ...AL_TORNEO, player_name: undefined }),
    );
    pinta(t);
    expect(frase()).toBe('Un jugador se ha unido a Copa con tu enlace');
  });

  it.each([
    ['INVITE_LINK_JOINED'],
    ['INVITE_LINK_SLOT_CLAIMED'],
    ['INVITE_LINK_ENTRY_REQUESTED'],
  ])('L8: %s sin destino no lleva a ningún sitio', (tipo) => {
    const [t] = tarjetaDe(evento(tipo, {}));
    pinta(t);
    expect(enlace()).toBeNull();
  });

  it('L9: en inglés', () => {
    const [t1] = tarjetaDe(evento('INVITE_LINK_JOINED', AL_TORNEO));
    const { unmount } = pinta(t1, 'en');
    expect(frase()).toBe('Juan joined Copa with your link');
    unmount();
    const [t2] = tarjetaDe(
      evento('INVITE_LINK_SLOT_CLAIMED', {
        ...A_LA_PARTIDA,
        slot_name: 'Juan P.',
      }),
    );
    const segunda = pinta(t2, 'en');
    expect(frase()).toBe(
      'Juan accepted your WhatsApp invitation to your match at El Saler',
    );
    segunda.unmount();
    const [t3] = tarjetaDe(
      evento('INVITE_LINK_ENTRY_REQUESTED', AL_TORNEO),
      evento('INVITE_LINK_ENTRY_REQUESTED', {
        ...AL_TORNEO,
        player_id: 'u3',
      }),
    );
    pinta(t3, 'en');
    expect(frase()).toBe('Juan and 1 other person want to join Copa');
  });

  it('L10: un id raro va codificado en la ruta', () => {
    const [t] = tarjetaDe(
      evento('INVITE_LINK_JOINED', { quick_match_id: 'q 1?x' }),
    );
    pinta(t);
    expect(enlace()).toHaveAttribute(
      'href',
      '/quick-matches/q%201%3Fx/scoring',
    );
  });

  it('L11: el perfil de un amigo va codificado, y en su perfil no enlaza (FE #150)', () => {
    const RARO = 'u 2?x';
    const logro = {
      clave: 'b1',
      tipo: 'BIRDIE',
      autorId: RARO,
      eventos: [
        evento(
          'BIRDIE',
          { count: 1, from_tournament: true },
          {
            userId: RARO,
            sourceMatchId: 'mt',
          },
        ),
      ],
      instante: new Date(2026, 11, 11, 17, 55),
      nueva: false,
    };
    const autores = { ...AUTORES, [RARO]: { id: RARO, displayName: 'Raro' } };
    const pintaEn = (perfilActualId) =>
      render(
        <I18nextProvider i18n={instancias.es}>
          <MemoryRouter>
            <ActivityEventCard
              tarjeta={logro}
              autores={autores}
              campos={{}}
              yoId={YO}
              perfilActualId={perfilActualId}
              ahora={AHORA}
            />
          </MemoryRouter>
        </I18nextProvider>,
      );
    const { unmount } = pintaEn(undefined);
    expect(enlace()).toHaveAttribute('href', '/players/u%202%3Fx');
    unmount();
    pintaEn(RARO);
    expect(enlace()).toBeNull();
  });
});
