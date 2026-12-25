import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  MemoryRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from 'react-router';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';
import { InviteLinkError } from '../../domain/value_objects/InviteLink';
import {
  guardaLaEntradaPorEnlace,
  rutaDeLaEntradaPorEnlace,
} from '../../utils/entradaPorEnlace';

/**
 * La página de un enlace de invitación por WhatsApp, `/i/:token` (W6-W9, ADR-066).
 *
 *   #   | situación                                   | qué se ve / qué pasa
 *   ----|---------------------------------------------|-----------------------------------------
 *   A1  | el enlace no existe (token malo o 404)      | «Este enlace no es válido» y qué hacer;
 *       |                                             | ni ficha ni botones
 *   A2  | 429 al verlo                                | «Inténtalo más tarde»
 *   A3  | otro fallo al verlo (sin red, 500)          | el genérico y «Reintentar», que vuelve a
 *       |                                             | pedirlo
 *   B1  | abierto, sin sesión (torneo)                | tipo, nombre (h1), quién invita, fecha en
 *       |                                             | el idioma, campo, modalidad, plazas;
 *       |                                             | «Crear cuenta» e «Iniciar sesión»; sin
 *       |                                             | «Entrar»; cabecera pública
 *   B2  | «Crear cuenta»                              | apunta la entrada y va a /register
 *   B3  | «Iniciar sesión»                            | apunta la entrada y va a /login con la
 *       |                                             | vuelta a /i/<token>
 *   B4  | requires_approval                           | «El organizador revisará tu entrada»;
 *       |                                             | con sesión, «Pedir entrar»
 *   B5  | anulado                                     | «Este enlace se ha anulado»; sin quién
 *       |                                             | invita ni botones
 *   B6  | cerrado / lleno, sin huecos                 | su aviso, sin botones
 *   B7  | partida sin nombre                          | «Partida en <campo>»
 *   C1  | con sesión, «Entrar»                        | entra con el token canónico; «Ya estás
 *       |                                             | dentro» y al torneo
 *   C2  | ya estaba dentro                            | «Ya estabas dentro» y al destino
 *   C3  | pending_approval                            | «Solicitud enviada», sin «Ya estás dentro»
 *       |                                             | ni salir de la página
 *   C4  | partida rápida                              | a su anotación
 *   C5  | 409 con cada motivo                         | su aviso; se queda
 *   C6  | 409 ALREADY_USED / ALREADY_PLAYING          | su aviso, y la vista otra vez, sin espera
 *   C6b | otro 409 (CLOSED)                           | su aviso, sin volver a pedir la vista
 *   C7  | 400 GENDER_REQUIRED                         | pide el género aquí; guardar lo manda y
 *       |                                             | vuelve a entrar
 *   C8  | 400 HANDICAP_REQUIRED                       | pide el hándicap; guardar lo manda y
 *       |                                             | vuelve a entrar
 *   C9  | guardar el dato falla                       | su aviso, sin volver a entrar
 *   C10 | 429 al entrar                               | «Inténtalo más tarde»
 *   C11 | falta el género y, tras darlo, el hándicap  | el campo del hándicap sale vacío (no
 *       |                                             | arrastra el género) y se entra al final
 *   C12 | tras guardar el dato                        | se refresca el usuario de la sesión,
 *       |                                             | ANTES de volver a entrar
 *   C13 | guardar el dato: sin red o 403              | «No se ha podido guardar», no «revisa
 *       |                                             | el dato»; un 400/422 sí es el dato
 *   C14 | 401 al entrar (sesión caducada)             | su aviso e «Iniciar sesión», que vuelve
 *       |                                             | aquí
 *   C15 | 403 al entrar                               | «Recarga la página»
 *   A4  | 401 al verlo                                | su aviso e «Iniciar sesión»
 *   B8  | un estado que no se conoce, o sin él        | el genérico, sin botones
 *   P1  | personal (ADR-067)                          | «Ana te ha invitado a la partida en Abama»
 *   P2  | personal con barra                          | su barra, fija (la vista no trae las del campo)
 *   P3  | personal, con sesión                        | entra directo a su sitio, solo con el token
 *   P4  | USED / ALREADY_PLAYING / CLOSED / FULL /    | su texto, sin entrar
 *       | REVOKED                                     |
 *   P6  | ALREADY_PLAYING al entrar                   | su texto
 *   P7  | sin la app                                  | banner de la App Store con este enlace
 *   P8  | Google Play sin publicar                    | sin botón
 *   E1  | vuelve con sesión y su entrada apuntada     | NO entra sola (Agustín, 11 dic): pulsa
 *       |                                             | «Entrar»; la entrada se gasta
 *   E2  | la apuntada es de otro enlace               | no entra sola y no se gasta
 *   E3  | con sesión y sin nada apuntado              | no entra sola
 *   E4  | otra cuenta en esa pestaña, con la entrada  | ningún POST
 *   F1  | mientras se sabe si hay sesión              | ni «Entrar» ni «Crear cuenta»
 *   S1  | la sesión se resuelve tras la primera vista | se vuelve a pedir la vista: quien ya
 *       | (anónima, con aprobación)                   | estaba invitado ve «Entrar»
 *   S2  | de /i/A a /i/B en la misma pestaña          | nada de A (ni su ficha ni entrar con
 *       |                                             | su token)
 *   C16 | 403 por los Términos sin aceptar            | su aviso y «Aceptarlos», que vuelve aquí
 *   C17 | doble toque en «Guardar y entrar»           | se guarda y se entra una sola vez
 *   C18 | cambia de hueco mientras completa el perfil | se entra con el hueco elegido ahora
 *   C19 | se cambia de enlace mientras se entraba     | ni «Ya estás dentro» ni navegar
 *   N1  | mientras la página está montada             | `<meta name="robots" content="noindex">`
 *       |                                             | en el head, también cargando o con
 *       |                                             | error; al salir, se quita
 *   X1  | accesibilidad                               | axe sin nada en los estados principales
 *   B2  | iPhone, fuera de la app, con su ficha       | «Abrir en la app», a app.comebackgolf.com
 *       |                                             | con el token que da la API
 *   B1  | iPhone dentro de la app                     | sin «Abrir en la app»
 *   B9  | no existe o con error                       | sin «Abrir en la app»
 *   B10 | la invitación ya no se puede usar (USED,     | sin «Abrir en la app»: solo con OPEN
 *       | CLOSED, FULL, REVOKED, ALREADY_PLAYING, otro)|
 *   B11 | dónde                                       | tras «Crear cuenta»/«Entrar»: no empuja
 *   B12 | iOS fuera de la app (también el iPad que se  | la insignia de la App Store (el Worker
 *       | declara Mac), con o sin la invitación usable | manda a www a quien dice ser un Mac)
 *   B13 | dentro de la app, o fuera de iOS             | sin la insignia
 */

const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';
const CANONICO = 'ZyXwVuTsRqPoNmLkJiHgFe.ZyXwVuTsRqPoNmLkJiHgFe';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, opciones) => {
      const valor =
        opciones?.name ?? opciones?.course ?? opciones?.count ?? opciones?.tee;
      return valor !== undefined ? `${clave}:${valor}` : clave;
    },
    i18n: { language: 'es' },
  }),
}));

const sesion = vi.hoisted(() => ({ actual: { user: null, loading: false } }));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => sesion.actual,
}));

vi.mock('../../components/layout/Header', () => ({
  default: () => <header data-testid="cabecera-publica" />,
}));
vi.mock('../../components/layout/HeaderAuth', () => ({
  default: () => <header data-testid="cabecera-con-sesion" />,
}));
vi.mock('../../components/layout/Footer', () => ({ default: () => null }));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock('../../utils/toast', () => ({ default: toast }));

const casos = vi.hoisted(() => ({
  preview: vi.fn(),
  join: vi.fn(),
  perfil: vi.fn(),
  handicap: vi.fn(),
}));
vi.mock('../../composition', () => ({
  updateUserProfileUseCase: { execute: (...a) => casos.perfil(...a) },
  updateManualHandicapUseCase: { execute: (...a) => casos.handicap(...a) },
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  previewInviteLinkUseCase: { execute: (...a) => casos.preview(...a) },
  joinByInviteLinkUseCase: { execute: (...a) => casos.join(...a) },
}));

// La dirección de la App Store, cambiable por test (P7b)
const tienda = vi.hoisted(() => ({ enlace: null }));
vi.mock('../../utils/tiendaDeApple', async (importOriginal) => {
  const original = await importOriginal();
  tienda.enlace = original.ENLACE_DE_LA_APP_STORE;
  return {
    ...original,
    get ENLACE_DE_LA_APP_STORE() {
      return tienda.enlace;
    },
  };
});

// Dónde se abre: iPhone o no, dentro de la app o no («Abrir en la app»)
const dispositivo = vi.hoisted(() => ({ ios: false, app: false }));
vi.mock('../../utils/standalone', async (importOriginal) => ({
  ...(await importOriginal()),
  esDispositivoIOS: () => dispositivo.ios,
  esLaAppDeLasTiendas: () => dispositivo.app,
  detectStandalone: () => dispositivo.app,
}));
// «Abrir en la app», encendido aquí (DECISIÓN: sale apagado hasta la app 1.3)
vi.mock('../../utils/appDeLasTiendas', async (importOriginal) => ({
  ...(await importOriginal()),
  ABRIR_EN_LA_APP: { ios: true, android: true },
}));

const { default: InviteLinkPage } = await import('./InviteLinkPage');

const USUARIO = { id: 'u-1', first_name: 'Eva' };
const conSesion = () => {
  sesion.actual = { user: USUARIO, loading: false, refetch: vi.fn() };
};
const sinSesion = () => {
  sesion.actual = { user: null, loading: false, refetch: vi.fn() };
};

const vista = (extra = {}) => ({
  targetKind: 'COMPETITION',
  inviterName: 'Ana',
  targetName: 'Copa de Invierno',
  date: '2026-12-20',
  courseName: 'La Reserva',
  format: 'STABLEFORD',
  freePlaces: 3,
  state: 'OPEN',
  token: CANONICO,
  requiresApproval: false,
  ...extra,
});

const fallo = (problem) => new InviteLinkError(problem);

const Donde = ({ texto }) => {
  const location = useLocation();
  return (
    <p>
      {texto}
      <span data-testid="vuelta">{location.state?.from?.pathname ?? ''}</span>
    </p>
  );
};

const abrir = (token = TOKEN) =>
  render(
    <MemoryRouter initialEntries={[`/i/${token}`]}>
      <Routes>
        <Route path="/i/:token" element={<InviteLinkPage />} />
        <Route path="/login" element={<Donde texto="login" />} />
        <Route path="/register" element={<Donde texto="registro" />} />
        <Route path="/dashboard" element={<p>panel</p>} />
        <Route path="/competitions/:id" element={<p>torneo</p>} />
        <Route path="/quick-matches/:id/scoring" element={<p>anotación</p>} />
      </Routes>
    </MemoryRouter>,
  );

const IrA = ({ ruta }) => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(ruta)}>
      ir-a
    </button>
  );
};

const arbol = (token = TOKEN, otra = null) => (
  <MemoryRouter initialEntries={[`/i/${token}`]}>
    {otra && <IrA ruta={`/i/${otra}`} />}
    <Routes>
      <Route path="/i/:token" element={<InviteLinkPage />} />
      <Route path="/accept-terms" element={<Donde texto="aceptar" />} />
      <Route path="/competitions/:id" element={<p>torneo</p>} />
    </Routes>
  </MemoryRouter>
);

const boton = (nombre) => screen.getByRole('button', { name: nombre });
const sinBoton = (nombre) =>
  expect(
    screen.queryByRole('button', { name: nombre }),
  ).not.toBeInTheDocument();

describe('InviteLinkPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    sinSesion();
    casos.preview.mockResolvedValue(vista());
    casos.join.mockResolvedValue({
      targetKind: 'COMPETITION',
      targetId: 'c1',
      alreadyIn: false,
      pendingApproval: false,
    });
    casos.perfil.mockResolvedValue({});
    casos.handicap.mockResolvedValue({});
  });

  describe('A: no se puede ver', () => {
    it('A1: el enlace no existe', async () => {
      casos.preview.mockRejectedValue(fallo('NOT_FOUND'));
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.NOT_FOUND'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('inviteLink.problems.NOT_FOUND_HINT'),
      ).toBeInTheDocument();
      sinBoton('inviteLink.actions.signUp');
      sinBoton('inviteLink.actions.join');
      expect(casos.preview).toHaveBeenCalledWith(TOKEN);
    });

    it('A2: 429 al verlo', async () => {
      casos.preview.mockRejectedValue(fallo('TOO_MANY_REQUESTS'));
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.TOO_MANY_REQUESTS'),
      ).toBeInTheDocument();
    });

    it('A5: sin red, «Sin conexión» y «Reintentar»', async () => {
      casos.preview.mockRejectedValueOnce(fallo('OFFLINE'));
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.OFFLINE'),
      ).toBeInTheDocument();
      fireEvent.click(boton('inviteLink.actions.retry'));
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Copa de Invierno',
        }),
      ).toBeInTheDocument();
    });

    it('A3: otro fallo: el genérico y «Reintentar»', async () => {
      casos.preview.mockRejectedValueOnce(new Error('sin red'));
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.UNKNOWN'),
      ).toBeInTheDocument();
      fireEvent.click(boton('inviteLink.actions.retry'));
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Copa de Invierno',
        }),
      ).toBeInTheDocument();
      expect(casos.preview).toHaveBeenCalledTimes(2);
    });
  });

  describe('B: la ficha', () => {
    it('B1: abierto y sin sesión', async () => {
      abrir();
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Copa de Invierno',
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText('inviteLink.kind.COMPETITION'),
      ).toBeInTheDocument();
      expect(screen.getByText('inviteLink.invitedBy:Ana')).toBeInTheDocument();
      expect(screen.getByText('Dom 20 dic')).toBeInTheDocument();
      expect(screen.getByText('La Reserva')).toBeInTheDocument();
      expect(
        screen.getByText('inviteLink.formats.STABLEFORD'),
      ).toBeInTheDocument();
      expect(screen.getByText('inviteLink.freePlaces:3')).toBeInTheDocument();
      expect(boton('inviteLink.actions.signUp')).toBeEnabled();
      expect(boton('inviteLink.actions.signIn')).toBeEnabled();
      sinBoton('inviteLink.actions.join');
      expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
      expect(
        screen.queryByText('inviteLink.requiresApproval'),
      ).not.toBeInTheDocument();
    });

    it('B2: «Crear cuenta» apunta la entrada y va al registro', async () => {
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.signUp',
        }),
      );
      expect(await screen.findByText('registro')).toBeInTheDocument();
      expect(rutaDeLaEntradaPorEnlace()).toBe(`/i/${TOKEN}`);
    });

    it('B3: «Iniciar sesión» apunta la entrada y vuelve aquí', async () => {
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.signIn',
        }),
      );
      expect(await screen.findByText('login')).toBeInTheDocument();
      expect(screen.getByTestId('vuelta')).toHaveTextContent(`/i/${TOKEN}`);
      expect(rutaDeLaEntradaPorEnlace()).toBe(`/i/${TOKEN}`);
    });

    it('B4: con aprobación, lo dice; con sesión, «Pedir entrar»', async () => {
      casos.preview.mockResolvedValue(vista({ requiresApproval: true }));
      conSesion();
      abrir();
      expect(
        await screen.findByText('inviteLink.requiresApproval'),
      ).toBeInTheDocument();
      expect(boton('inviteLink.actions.requestJoin')).toBeEnabled();
      sinBoton('inviteLink.actions.join');
    });

    it('B5: anulado', async () => {
      casos.preview.mockResolvedValue({
        ...vista(),
        inviterName: null,
        targetName: null,
        date: null,
        courseName: null,
        format: null,
        freePlaces: null,
        state: 'REVOKED',
      });
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.REVOKED'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/invitedBy/)).not.toBeInTheDocument();
      sinBoton('inviteLink.actions.signUp');
      sinBoton('inviteLink.actions.signIn');
    });

    it.each(['CLOSED', 'FULL'])('B6: %s, sin huecos', async (state) => {
      casos.preview.mockResolvedValue(vista({ state }));
      conSesion();
      abrir();
      expect(
        await screen.findByText(`inviteLink.problems.${state}`),
      ).toBeInTheDocument();
      sinBoton('inviteLink.actions.join');
      expect(
        screen.queryByText(/inviteLink.freePlaces/),
      ).not.toBeInTheDocument();
    });

    it('B7: partida sin nombre: por su campo', async () => {
      casos.preview.mockResolvedValue(
        vista({
          targetKind: 'QUICK_MATCH',
          targetName: null,
          format: 'FOURBALL',
        }),
      );
      abrir();
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'inviteLink.matchAt:La Reserva',
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText('inviteLink.kind.QUICK_MATCH'),
      ).toBeInTheDocument();
    });
  });

  describe('C: entrar con sesión', () => {
    beforeEach(conSesion);

    it('C1: entra con el token canónico y va al torneo', async () => {
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(casos.join).toHaveBeenCalledWith(CANONICO);
      expect(toast.success).toHaveBeenCalledWith('inviteLink.done.joined');
    });

    it('C2: ya estaba dentro', async () => {
      casos.join.mockResolvedValue({
        targetKind: 'COMPETITION',
        targetId: 'c1',
        alreadyIn: true,
        pendingApproval: false,
      });
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(toast.success).toHaveBeenCalledWith('inviteLink.done.alreadyIn');
    });

    it('C3: una solicitud no es estar dentro', async () => {
      casos.preview.mockResolvedValue(vista({ requiresApproval: true }));
      casos.join.mockResolvedValue({
        targetKind: 'COMPETITION',
        targetId: 'c1',
        alreadyIn: false,
        pendingApproval: true,
      });
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.requestJoin',
        }),
      );
      expect(
        await screen.findByText('inviteLink.done.requestSentTitle'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('inviteLink.done.requestSent'),
      ).toBeInTheDocument();
      expect(screen.queryByText('torneo')).not.toBeInTheDocument();
      expect(toast.success).not.toHaveBeenCalledWith('inviteLink.done.joined');
      expect(toast.success).not.toHaveBeenCalledWith(
        'inviteLink.done.alreadyIn',
      );
      sinBoton('inviteLink.actions.requestJoin');
      // Ningún enlace a la ficha del torneo: con solo la solicitud, da 404
      expect(document.querySelector('a[href*="/competitions"]')).toBeNull();
    });

    it('C20: sin red al entrar, «Sin conexión»', async () => {
      conSesion();
      casos.join.mockRejectedValueOnce(fallo('OFFLINE'));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.problems.OFFLINE',
      );
    });

    it('C4: una partida rápida, a su anotación', async () => {
      casos.preview.mockResolvedValue(vista({ targetKind: 'QUICK_MATCH' }));
      casos.join.mockResolvedValue({
        targetKind: 'QUICK_MATCH',
        targetId: 'q1',
        alreadyIn: false,
        pendingApproval: false,
      });
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      expect(await screen.findByText('anotación')).toBeInTheDocument();
    });

    it.each(['CLOSED', 'FULL', 'REVOKED', 'OWN_LINK', 'ALREADY_PLAYING'])(
      'C5: 409 %s',
      async (motivo) => {
        casos.join.mockRejectedValue(fallo(motivo));
        abrir();
        fireEvent.click(
          await screen.findByRole('button', {
            name: 'inviteLink.actions.join',
          }),
        );
        expect(await screen.findByRole('alert')).toHaveTextContent(
          `inviteLink.problems.${motivo}`,
        );
        expect(screen.queryByText('torneo')).not.toBeInTheDocument();
      },
    );

    it.each(['ALREADY_USED', 'ALREADY_PLAYING'])(
      'C6: %s al entrar: su aviso, y la ficha se pone al día sin espera',
      async (motivo) => {
        casos.join.mockRejectedValue(fallo(motivo));
        abrir();
        fireEvent.click(
          await screen.findByRole('button', {
            name: 'inviteLink.actions.join',
          }),
        );
        expect(await screen.findByRole('alert')).toHaveTextContent(
          `inviteLink.problems.${motivo}`,
        );
        await waitFor(() => expect(casos.preview).toHaveBeenCalledTimes(2));
        expect(screen.queryByText('inviteLink.loading')).toBeNull();
      },
    );

    it.each([
      ['ALREADY_USED', 'USED'],
      ['ALREADY_PLAYING', 'ALREADY_PLAYING'],
    ])(
      'C6e: %s y la ficha releída ya no deja entrar: el motivo una sola vez',
      async (motivo, estado) => {
        casos.join.mockRejectedValue(fallo(motivo));
        abrir();
        fireEvent.click(
          await screen.findByRole('button', {
            name: 'inviteLink.actions.join',
          }),
        );
        casos.preview.mockResolvedValue(vista({ state: estado }));
        await waitFor(() => expect(casos.preview).toHaveBeenCalledTimes(2));
        await waitFor(() =>
          expect(
            screen.queryByRole('button', { name: 'inviteLink.actions.join' }),
          ).toBeNull(),
        );
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.getAllByText(/inviteLink\.problems\./)).toHaveLength(1);
      },
    );

    it('C6f: limpiado al releer, el aviso no vuelve si la ficha reabre', async () => {
      casos.join.mockRejectedValue(fallo('ALREADY_USED'));
      const { rerender } = abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      casos.preview.mockResolvedValue(vista({ state: 'USED' }));
      await waitFor(() => expect(casos.preview).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
      // Otra lectura (otra sesión) la trae abierta: el aviso no reaparece
      casos.preview.mockResolvedValue(vista());
      sesion.actual = { ...sesion.actual, user: { ...USUARIO, id: 'otro' } };
      rerender(
        <MemoryRouter initialEntries={[`/i/${TOKEN}`]}>
          <Routes>
            <Route path="/i/:token" element={<InviteLinkPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await waitFor(() => expect(casos.preview).toHaveBeenCalledTimes(3));
      expect(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('C6g: otro motivo (cerrado) se sigue diciendo con la ficha releída', async () => {
      casos.join.mockRejectedValue(fallo('CLOSED'));
      const { rerender } = abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.problems.CLOSED',
      );
      casos.preview.mockResolvedValue(vista({ state: 'CLOSED' }));
      sesion.actual = { ...sesion.actual, user: { ...USUARIO, id: 'otro' } };
      rerender(
        <MemoryRouter initialEntries={[`/i/${TOKEN}`]}>
          <Routes>
            <Route path="/i/:token" element={<InviteLinkPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await waitFor(() => expect(casos.preview).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'inviteLink.actions.join' }),
        ).toBeNull(),
      );
      expect(screen.getByRole('alert')).toHaveTextContent(
        'inviteLink.problems.CLOSED',
      );
    });

    it('C6c: si esa recarga falla, se queda la ficha que había', async () => {
      casos.join.mockRejectedValue(fallo('ALREADY_USED'));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      casos.preview.mockRejectedValue(fallo('NOT_FOUND'));
      await waitFor(() => expect(casos.preview).toHaveBeenCalledTimes(2));
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.getByRole('alert')).toHaveTextContent(
        'inviteLink.problems.ALREADY_USED',
      );
      expect(screen.queryByText('inviteLink.problems.NOT_FOUND')).toBeNull();
    });

    it('C6b: otro fallo al entrar no vuelve a pedir la ficha', async () => {
      casos.join.mockRejectedValue(fallo('CLOSED'));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.problems.CLOSED',
      );
      await new Promise((r) => setTimeout(r, 0));
      expect(casos.preview).toHaveBeenCalledTimes(1);
    });

    it('C7: falta el género: se pide aquí y se vuelve a entrar', async () => {
      casos.join.mockRejectedValueOnce(fallo('GENDER_REQUIRED'));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      const campo = await screen.findByLabelText(
        'inviteLink.missing.genderLabel',
      );
      fireEvent.change(campo, { target: { value: 'FEMALE' } });
      fireEvent.click(boton('inviteLink.missing.save'));
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(casos.perfil).toHaveBeenCalledWith('u-1', { gender: 'FEMALE' });
      expect(casos.join).toHaveBeenCalledTimes(2);
    });

    it('C8: falta el hándicap: se pide aquí y se vuelve a entrar', async () => {
      casos.join.mockRejectedValueOnce(fallo('HANDICAP_REQUIRED'));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      const campo = await screen.findByLabelText(
        'inviteLink.missing.handicapLabel',
      );
      fireEvent.change(campo, { target: { value: '12.5' } });
      fireEvent.click(boton('inviteLink.missing.save'));
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(casos.handicap).toHaveBeenCalledWith({
        userId: 'u-1',
        handicap: '12.5',
      });
    });

    it('C9: guardar el dato falla: su aviso y no entra', async () => {
      casos.join.mockRejectedValueOnce(fallo('HANDICAP_REQUIRED'));
      casos.handicap.mockRejectedValue(new Error('fuera de rango'));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      fireEvent.change(
        await screen.findByLabelText('inviteLink.missing.handicapLabel'),
        { target: { value: '12.5' } },
      );
      fireEvent.click(boton('inviteLink.missing.save'));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.missing.invalid',
      );
      expect(casos.join).toHaveBeenCalledTimes(1);
    });

    it('C10: 429 al entrar', async () => {
      casos.join.mockRejectedValue(fallo('TOO_MANY_REQUESTS'));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.problems.TOO_MANY_REQUESTS',
      );
    });
  });

  describe('C: más casos al entrar', () => {
    beforeEach(conSesion);

    const pulsaEntrar = async () =>
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );

    it('C11: género y luego hándicap: el campo sale vacío', async () => {
      casos.join
        .mockRejectedValueOnce(fallo('GENDER_REQUIRED'))
        .mockRejectedValueOnce(fallo('HANDICAP_REQUIRED'));
      abrir();
      await pulsaEntrar();
      fireEvent.change(
        await screen.findByLabelText('inviteLink.missing.genderLabel'),
        { target: { value: 'FEMALE' } },
      );
      fireEvent.click(boton('inviteLink.missing.save'));
      const handicap = await screen.findByLabelText(
        'inviteLink.missing.handicapLabel',
      );
      expect(handicap).toHaveValue('');
      expect(boton('inviteLink.missing.save')).toBeDisabled();
      fireEvent.change(handicap, { target: { value: '8' } });
      fireEvent.click(boton('inviteLink.missing.save'));
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(casos.handicap).toHaveBeenCalledWith({
        userId: 'u-1',
        handicap: '8',
      });
      expect(casos.join).toHaveBeenCalledTimes(3);
    });

    it('C12: tras guardar el dato y entrar, se refresca el usuario', async () => {
      casos.join.mockRejectedValueOnce(fallo('GENDER_REQUIRED'));
      abrir();
      await pulsaEntrar();
      fireEvent.change(
        await screen.findByLabelText('inviteLink.missing.genderLabel'),
        { target: { value: 'MALE' } },
      );
      fireEvent.click(boton('inviteLink.missing.save'));
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(sesion.actual.refetch).toHaveBeenCalledTimes(1);
      // Antes del segundo intento de entrar
      expect(sesion.actual.refetch.mock.invocationCallOrder[0]).toBeLessThan(
        casos.join.mock.invocationCallOrder[1],
      );
    });

    it.each([
      ['sin red', Object.assign(new TypeError('red'), { sinConexion: true })],
      ['un 403', Object.assign(new Error('csrf'), { status: 403 })],
      ['un 500', Object.assign(new Error('x'), { status: 500 })],
    ])(
      'C13: guardar el dato con %s: «no se ha podido guardar»',
      async (_, e) => {
        casos.join.mockRejectedValueOnce(fallo('HANDICAP_REQUIRED'));
        casos.handicap.mockRejectedValue(e);
        abrir();
        await pulsaEntrar();
        fireEvent.change(
          await screen.findByLabelText('inviteLink.missing.handicapLabel'),
          { target: { value: '12' } },
        );
        fireEvent.click(boton('inviteLink.missing.save'));
        expect(await screen.findByRole('alert')).toHaveTextContent(
          'inviteLink.missing.notSaved',
        );
      },
    );

    it.each([[400], [422]])(
      'C13: guardar el dato con un %s: revisa el dato',
      async (status) => {
        casos.join.mockRejectedValueOnce(fallo('HANDICAP_REQUIRED'));
        casos.handicap.mockRejectedValue(
          Object.assign(new Error('mal'), { status }),
        );
        abrir();
        await pulsaEntrar();
        fireEvent.change(
          await screen.findByLabelText('inviteLink.missing.handicapLabel'),
          { target: { value: '12' } },
        );
        fireEvent.click(boton('inviteLink.missing.save'));
        expect(await screen.findByRole('alert')).toHaveTextContent(
          'inviteLink.missing.invalid',
        );
      },
    );

    it('C14: 401 al entrar: iniciar sesión, volviendo aquí', async () => {
      casos.join.mockRejectedValue(fallo('SESSION_EXPIRED'));
      abrir();
      await pulsaEntrar();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.problems.SESSION_EXPIRED',
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'inviteLink.actions.signIn' }),
      );
      expect(await screen.findByText('login')).toBeInTheDocument();
      expect(screen.getByTestId('vuelta')).toHaveTextContent(`/i/${TOKEN}`);
      expect(rutaDeLaEntradaPorEnlace()).toBe(`/i/${TOKEN}`);
    });

    it('C15: 403 al entrar: recargar', async () => {
      casos.join.mockRejectedValue(fallo('RELOAD'));
      abrir();
      await pulsaEntrar();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.problems.RELOAD',
      );
    });
  });

  describe('C: Términos, doble toque, hueco y cambio de enlace', () => {
    beforeEach(conSesion);

    it('C16: 403 por los Términos: aviso y «Aceptarlos», volviendo aquí', async () => {
      casos.join.mockRejectedValue(fallo('TERMS_PENDING'));
      render(arbol());
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'inviteLink.problems.TERMS_PENDING',
      );
      fireEvent.click(
        screen.getByRole('link', { name: 'inviteLink.actions.acceptTerms' }),
      );
      expect(await screen.findByText('aceptar')).toBeInTheDocument();
      expect(screen.getByTestId('vuelta')).toHaveTextContent(`/i/${TOKEN}`);
    });

    it('C17: doble toque en guardar: una sola vez', async () => {
      casos.join.mockRejectedValueOnce(fallo('GENDER_REQUIRED'));
      let suelta;
      casos.perfil.mockImplementation(() => new Promise((r) => (suelta = r)));
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      fireEvent.change(
        await screen.findByLabelText('inviteLink.missing.genderLabel'),
        { target: { value: 'MALE' } },
      );
      const guardar = boton('inviteLink.missing.save');
      fireEvent.click(guardar);
      fireEvent.click(guardar);
      expect(guardar).toBeDisabled();
      // Y aunque el formulario se envíe por otro lado (Intro), tampoco
      fireEvent.submit(guardar.closest('form'));
      suelta({});
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(casos.perfil).toHaveBeenCalledTimes(1);
      expect(casos.join).toHaveBeenCalledTimes(2);
    });

    it('C18: personal: tras completar el perfil entra con el token, sin más', async () => {
      casos.preview.mockResolvedValue(
        vista({ targetKind: 'QUICK_MATCH', personal: true, freePlaces: null }),
      );
      casos.join
        .mockRejectedValueOnce(fallo('HANDICAP_REQUIRED'))
        .mockResolvedValue({
          targetKind: 'QUICK_MATCH',
          targetId: 'q1',
          alreadyIn: false,
          pendingApproval: false,
        });
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      const campo = await screen.findByLabelText(
        'inviteLink.missing.handicapLabel',
      );
      fireEvent.change(campo, { target: { value: '10' } });
      fireEvent.click(boton('inviteLink.missing.save'));
      expect(await screen.findByText('anotación')).toBeInTheDocument();
      expect(casos.join).toHaveBeenLastCalledWith(CANONICO);
    });

    it('C19: cambiar de enlace mientras se entraba: ni aviso ni navegar', async () => {
      let suelta;
      casos.join.mockImplementation(() => new Promise((r) => (suelta = r)));
      casos.preview.mockImplementation((t) =>
        t === TOKEN
          ? Promise.resolve(vista())
          : Promise.resolve(vista({ targetName: 'Copa B' })),
      );
      render(arbol(TOKEN, CANONICO));
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'ir-a' }));
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Copa B' }),
      ).toBeInTheDocument();
      suelta({
        targetKind: 'COMPETITION',
        targetId: 'c1',
        alreadyIn: false,
        pendingApproval: false,
      });
      await new Promise((r) => setTimeout(r, 20));
      expect(toast.success).not.toHaveBeenCalled();
      expect(screen.queryByText('torneo')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Copa B',
      );
    });
  });

  it('A4: 401 al verlo: su aviso e «Iniciar sesión»', async () => {
    casos.preview.mockRejectedValue(fallo('SESSION_EXPIRED'));
    abrir();
    expect(
      await screen.findByText('inviteLink.problems.SESSION_EXPIRED'),
    ).toBeInTheDocument();
    fireEvent.click(boton('inviteLink.actions.signIn'));
    expect(await screen.findByText('login')).toBeInTheDocument();
    expect(screen.getByTestId('vuelta')).toHaveTextContent(`/i/${TOKEN}`);
  });

  it.each([[null], ['RARO']])(
    'B8: estado %p: el genérico, sin botones',
    async (state) => {
      conSesion();
      casos.preview.mockResolvedValue(vista({ state, personal: true }));
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.UNKNOWN'),
      ).toBeInTheDocument();
      sinBoton('inviteLink.actions.join');
      expect(
        screen.queryByText(/inviteLink.freePlaces/),
      ).not.toBeInTheDocument();
    },
  );

  // El enlace personal (ADR-067; R6, R7, R16): de una persona, a su sitio
  describe('P: el enlace personal', () => {
    const personal = (extra = {}) =>
      casos.preview.mockResolvedValue(
        vista({
          targetKind: 'QUICK_MATCH',
          targetName: null,
          courseName: 'Abama',
          freePlaces: null,
          personal: true,
          teeColor: 'YELLOW',
          teeGender: 'MALE',
          ...extra,
        }),
      );
    const entraBien = () =>
      casos.join.mockResolvedValue({
        targetKind: 'QUICK_MATCH',
        targetId: 'q1',
        alreadyIn: false,
        pendingApproval: false,
      });

    it('P1: «Ana te ha invitado a la partida en Abama», con la fecha', async () => {
      personal();
      abrir();
      expect(
        await screen.findByText('inviteLink.personal.by.QUICK_MATCH:Ana'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/inviteLink\.invitedBy/)).toBeNull();
      expect(screen.getByText('inviteLink.date')).toBeInTheDocument();
    });

    it('P1b: sin el nombre de quien invita, sin campo, o de un torneo', async () => {
      personal({ inviterName: null });
      const { unmount } = abrir();
      expect(
        await screen.findByText(
          'inviteLink.personal.anonymous.QUICK_MATCH:Abama',
        ),
      ).toBeInTheDocument();
      unmount();
      personal({ courseName: null });
      const otra = abrir();
      expect(
        await screen.findByText('inviteLink.personal.by.generic:Ana'),
      ).toBeInTheDocument();
      otra.unmount();
      personal({
        targetKind: 'COMPETITION',
        targetName: 'Copa',
        teeColor: null,
      });
      abrir();
      expect(
        await screen.findByText('inviteLink.personal.by.COMPETITION:Ana'),
      ).toBeInTheDocument();
    });

    it('P2: su barra se enseña fija, sin elegir otra', async () => {
      personal();
      abrir();
      expect(
        await screen.findByText(
          'inviteLink.personal.tee:form.teeColors.YELLOW (M)',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole('combobox')).toBeNull();
      expect(screen.queryByRole('radio')).toBeNull();
    });

    it('P2b: sin barra (un hueco de antes, o un torneo), no se habla de barra', async () => {
      personal({ teeColor: null, teeGender: null });
      abrir();
      await screen.findByRole('button', { name: 'inviteLink.actions.signUp' });
      expect(screen.queryByText(/inviteLink\.personal\.tee/)).toBeNull();
    });

    it('P3: con sesión entra directo a su sitio: solo el token', async () => {
      conSesion();
      personal();
      entraBien();
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      expect(await screen.findByText('anotación')).toBeInTheDocument();
      expect(casos.join).toHaveBeenCalledWith(CANONICO);
    });

    it.each([
      ['USED', 'inviteLink.problems.USED'],
      ['ALREADY_PLAYING', 'inviteLink.problems.ALREADY_PLAYING'],
      ['CLOSED', 'inviteLink.problems.CLOSED'],
      ['FULL', 'inviteLink.problems.FULL'],
      ['REVOKED', 'inviteLink.problems.REVOKED'],
    ])('P4: %s: su texto, sin entrar ni crear cuenta', async (state, texto) => {
      conSesion();
      personal({ state });
      abrir();
      expect(await screen.findByText(texto)).toBeInTheDocument();
      sinBoton('inviteLink.actions.join');
      sinBoton('inviteLink.actions.requestJoin');
      expect(screen.queryByText(/inviteLink\.personal\.tee/)).toBeNull();
    });

    it('P5: usada: nada de la partida ni de quien invita', async () => {
      casos.preview.mockResolvedValue({
        ...vista({ state: 'USED', personal: false }),
        inviterName: null,
        courseName: null,
        date: null,
        targetName: null,
      });
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.USED'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'inviteLink.genericTitle',
        }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/inviteLink\.invitedAnonymous/)).toBeNull();
    });

    it.each(['ALREADY_PLAYING'])(
      'P6: %s al entrar: su texto',
      async (problema) => {
        conSesion();
        personal();
        casos.join.mockRejectedValue(fallo(problema));
        abrir();
        fireEvent.click(
          await screen.findByRole('button', {
            name: 'inviteLink.actions.join',
          }),
        );
        expect(await screen.findByRole('alert')).toHaveTextContent(
          `inviteLink.problems.${problema}`,
        );
      },
    );

    it('P7: el banner de la App Store, con este enlace; al salir se quita', async () => {
      personal();
      const { unmount } = abrir();
      await screen.findByText('inviteLink.personal.by.QUICK_MATCH:Ana');
      const meta = document.head.querySelector('meta[name="apple-itunes-app"]');
      expect(meta.getAttribute('content')).toBe(
        `app-id=6842559469, app-argument=${globalThis.location.origin}/i/${CANONICO}`,
      );
      unmount();
      expect(
        document.head.querySelector('meta[name="apple-itunes-app"]'),
      ).toBeNull();
    });

    it('P7b: sin el id de la app, sin banner (nunca «app-id=undefined»)', async () => {
      const antes = tienda.enlace;
      tienda.enlace = 'https://apps.apple.com/app/comeback-golf';
      try {
        personal();
        abrir();
        await screen.findByText('inviteLink.personal.by.QUICK_MATCH:Ana');
        expect(
          document.head.querySelector('meta[name="apple-itunes-app"]'),
        ).toBeNull();
      } finally {
        tienda.enlace = antes;
      }
    });

    it('P8: fuera de Android, sin la insignia de Google Play', async () => {
      personal();
      abrir();
      await screen.findByText('inviteLink.personal.by.QUICK_MATCH:Ana');
      expect(
        screen.queryByRole('link', { name: 'googlePlay.badgeAlt' }),
      ).toBeNull();
    });

    it.each(['NOT_FOUND', 'OFFLINE'])(
      'P8: en Android, si el enlace falla (%s), Google Play sigue bajo el aviso',
      async (problema) => {
        const antes = Object.getOwnPropertyDescriptor(
          globalThis.navigator,
          'userAgent',
        );
        Object.defineProperty(globalThis.navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/150.0.0.0',
          configurable: true,
        });
        try {
          casos.preview.mockRejectedValue(fallo(problema));
          abrir();
          const aviso = await screen.findByText(
            `inviteLink.problems.${problema}`,
          );
          const insignia = screen.getByRole('link', {
            name: 'googlePlay.badgeAlt',
          });
          expect(
            aviso.compareDocumentPosition(insignia) &
              globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
          ).toBeTruthy();
        } finally {
          if (antes)
            Object.defineProperty(globalThis.navigator, 'userAgent', antes);
          else delete globalThis.navigator.userAgent;
        }
      },
    );

    it('P8: fuera de Android, un enlace que falla no trae insignia', async () => {
      casos.preview.mockRejectedValue(fallo('NOT_FOUND'));
      abrir();
      await screen.findByText('inviteLink.problems.NOT_FOUND');
      expect(
        screen.queryByRole('link', { name: 'googlePlay.badgeAlt' }),
      ).toBeNull();
    });

    it('P8: dentro de la app de Android, sin la insignia: ya la tiene', async () => {
      const antes = Object.getOwnPropertyDescriptor(
        globalThis.navigator,
        'userAgent',
      );
      Object.defineProperty(globalThis.navigator, 'userAgent', {
        value: 'Mozilla/5.0 (Linux; Android 15; wv) ComebackGolfApp/1.3',
        configurable: true,
      });
      dispositivo.app = true;
      try {
        personal();
        abrir();
        await screen.findByText('inviteLink.personal.by.QUICK_MATCH:Ana');
        expect(
          screen.queryByRole('link', { name: 'googlePlay.badgeAlt' }),
        ).toBeNull();
      } finally {
        dispositivo.app = false;
        if (antes)
          Object.defineProperty(globalThis.navigator, 'userAgent', antes);
        else delete globalThis.navigator.userAgent;
      }
    });

    it('P8: en Android, la insignia de Google Play arriba, antes de la ficha', async () => {
      const antes = Object.getOwnPropertyDescriptor(
        globalThis.navigator,
        'userAgent',
      );
      Object.defineProperty(globalThis.navigator, 'userAgent', {
        value: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/150.0.0.0',
        configurable: true,
      });
      try {
        personal();
        abrir();
        const ficha = await screen.findByText(
          'inviteLink.personal.by.QUICK_MATCH:Ana',
        );
        const insignia = screen.getByRole('link', {
          name: 'googlePlay.badgeAlt',
        });
        expect(insignia).toHaveAttribute(
          'href',
          'https://play.google.com/store/apps/details?id=com.comebackgolf.app',
        );
        expect(
          insignia.compareDocumentPosition(ficha) &
            globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      } finally {
        if (antes)
          Object.defineProperty(globalThis.navigator, 'userAgent', antes);
        else delete globalThis.navigator.userAgent;
      }
    });

    // Al entrar, un solo aviso (2.ª pasada y PR #169)
    it('P9: al entrar se quitan solo los avisos del registro y la entrada', async () => {
      conSesion();
      personal();
      entraBien();
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith('inviteLink.done.joined'),
      );
      expect(toast.dismiss.mock.calls).toEqual([
        ['aviso-cuenta-creada'],
        ['aviso-bienvenida'],
      ]);
      expect(toast.dismiss.mock.invocationCallOrder[1]).toBeLessThan(
        toast.success.mock.invocationCallOrder[0],
      );
      expect(toast.success).toHaveBeenCalledTimes(1);
    });

    it('P10: con el correo sin verificar, su aviso vuelve tras «Ya estás dentro»', async () => {
      sesion.actual = {
        user: { ...USUARIO, email_verified: false },
        loading: false,
        refetch: vi.fn(),
      };
      personal();
      entraBien();
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      await waitFor(() =>
        expect(toast.info).toHaveBeenCalledWith(
          'auth:login.verifyEmailMessage',
          expect.objectContaining({ id: 'aviso-verifica-el-correo' }),
        ),
      );
      expect(toast.success.mock.invocationCallOrder[0]).toBeLessThan(
        toast.info.mock.invocationCallOrder[0],
      );
    });

    it('P11: con el correo verificado, no', async () => {
      sesion.actual = {
        user: { ...USUARIO, email_verified: true },
        loading: false,
        refetch: vi.fn(),
      };
      personal();
      entraBien();
      abrir();
      fireEvent.click(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      );
      await waitFor(() => expect(toast.success).toHaveBeenCalled());
      expect(toast.info).not.toHaveBeenCalled();
    });

    it('P12: con sesión y el torneo cerrado para él (le quitaron), ni «Entrar» ni «Pedir entrar»', async () => {
      conSesion();
      casos.preview.mockResolvedValue(
        vista({ state: 'CLOSED', requiresApproval: true }),
      );
      abrir();
      expect(
        await screen.findByText('inviteLink.problems.CLOSED'),
      ).toBeInTheDocument();
      sinBoton('inviteLink.actions.join');
      sinBoton('inviteLink.actions.requestJoin');
    });
  });

  describe('E: de vuelta con sesión', () => {
    it('E1: con su entrada apuntada, NO entra sola: pulsa «Entrar»', async () => {
      guardaLaEntradaPorEnlace({ token: TOKEN });
      conSesion();
      abrir();
      const entrar = await screen.findByRole('button', {
        name: 'inviteLink.actions.join',
      });
      // Se deja pasar un momento: lo que entraba solo lo hacía tras un microtask
      await new Promise((r) => setTimeout(r, 50));
      expect(casos.join).not.toHaveBeenCalled();
      expect(rutaDeLaEntradaPorEnlace()).toBeNull();
      fireEvent.click(entrar);
      expect(await screen.findByText('torneo')).toBeInTheDocument();
      expect(casos.join).toHaveBeenCalledTimes(1);
    });

    it('E4: otra cuenta en esa pestaña: ningún POST', async () => {
      guardaLaEntradaPorEnlace({ token: TOKEN });
      sesion.actual = {
        user: { id: 'otra-cuenta', first_name: 'Otro' },
        loading: false,
        refetch: vi.fn(),
      };
      abrir();
      await screen.findByRole('button', { name: 'inviteLink.actions.join' });
      await new Promise((r) => setTimeout(r, 50));
      expect(casos.join).not.toHaveBeenCalled();
    });

    it('E2: la apuntada es de otro enlace: no entra sola ni se gasta', async () => {
      guardaLaEntradaPorEnlace({ token: CANONICO });
      conSesion();
      abrir();
      expect(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      ).toBeInTheDocument();
      expect(casos.join).not.toHaveBeenCalled();
      expect(rutaDeLaEntradaPorEnlace()).toBe(`/i/${CANONICO}`);
    });

    it('E3: sin nada apuntado: no entra sola', async () => {
      conSesion();
      abrir();
      expect(
        await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
      ).toBeInTheDocument();
      expect(casos.join).not.toHaveBeenCalled();
    });
  });

  it('F1: mientras se sabe si hay sesión, ni entrar ni crear cuenta', async () => {
    sesion.actual = { user: null, loading: true, refetch: vi.fn() };
    abrir();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Copa de Invierno',
      }),
    ).toBeInTheDocument();
    sinBoton('inviteLink.actions.join');
    sinBoton('inviteLink.actions.signUp');
  });

  it('S1: al resolverse la sesión se vuelve a pedir la vista', async () => {
    sesion.actual = { user: null, loading: true, refetch: vi.fn() };
    casos.preview
      .mockResolvedValueOnce(vista({ requiresApproval: true }))
      .mockResolvedValue(vista({ requiresApproval: false }));
    const { rerender } = render(arbol());
    expect(
      await screen.findByText('inviteLink.requiresApproval'),
    ).toBeInTheDocument();
    conSesion();
    rerender(arbol());
    expect(
      await screen.findByRole('button', { name: 'inviteLink.actions.join' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('inviteLink.requiresApproval'),
    ).not.toBeInTheDocument();
    expect(casos.preview).toHaveBeenCalledTimes(2);
  });

  it('S2: de un enlace a otro no queda nada del primero', async () => {
    conSesion();
    casos.preview.mockImplementation((t) =>
      t === TOKEN
        ? Promise.resolve(vista({ targetName: 'Copa A' }))
        : new Promise(() => {}),
    );
    render(arbol(TOKEN, CANONICO));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Copa A' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ir-a' }));
    await waitFor(() => expect(casos.preview).toHaveBeenCalledWith(CANONICO));
    expect(screen.queryByText('Copa A')).not.toBeInTheDocument();
    sinBoton('inviteLink.actions.join');
    expect(casos.join).not.toHaveBeenCalled();
  });

  describe('N1: noindex', () => {
    const robots = () =>
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute('content');

    it('con la ficha, y al salir se quita', async () => {
      const { unmount } = abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'Copa de Invierno',
      });
      expect(robots()).toBe('noindex');
      unmount();
      expect(robots()).toBeUndefined();
    });

    it('cargando y con el enlace que no existe', async () => {
      casos.preview.mockReturnValueOnce(new Promise(() => {}));
      const { unmount } = abrir();
      expect(robots()).toBe('noindex');
      unmount();
      casos.preview.mockRejectedValue(fallo('NOT_FOUND'));
      abrir();
      await screen.findByText('inviteLink.problems.NOT_FOUND');
      expect(robots()).toBe('noindex');
    });
  });

  describe('X1: accesibilidad', () => {
    it('sin sesión, uno personal con su barra', async () => {
      casos.preview.mockResolvedValue(
        vista({
          targetKind: 'QUICK_MATCH',
          personal: true,
          teeColor: 'YELLOW',
          teeGender: 'MALE',
        }),
      );
      const { container } = abrir();
      await screen.findByRole('button', { name: 'inviteLink.actions.signIn' });
      expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    });

    it('con sesión, pidiendo el hándicap', async () => {
      conSesion();
      casos.join.mockRejectedValueOnce(fallo('HANDICAP_REQUIRED'));
      const { container } = abrir();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'inviteLink.actions.join',
        }),
      );
      await screen.findByLabelText('inviteLink.missing.handicapLabel');
      expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    });

    it('el enlace no existe', async () => {
      casos.preview.mockRejectedValue(fallo('NOT_FOUND'));
      const { container } = abrir();
      await screen.findByText('inviteLink.problems.NOT_FOUND');
      expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    });
  });

  describe('«Abrir en la app»', () => {
    const abrirEnLaApp = () =>
      screen.queryByRole('link', { name: 'inviteLink.openInApp' });
    afterEach(() => {
      dispositivo.ios = false;
      dispositivo.app = false;
    });

    it('B2: en el iPhone, a la misma invitación en app.comebackgolf.com', async () => {
      dispositivo.ios = true;
      sinSesion();
      casos.preview.mockResolvedValue(vista());
      abrir();
      const enlace = await screen.findByRole('link', {
        name: 'inviteLink.openInApp',
      });
      // El token que da la API, como el banner de la App Store
      expect(enlace).toHaveAttribute(
        'href',
        `https://app.comebackgolf.com/i/${CANONICO}`,
      );
    });

    it('B1: dentro de la app del iPhone, no', async () => {
      dispositivo.ios = true;
      dispositivo.app = true;
      sinSesion();
      casos.preview.mockResolvedValue(vista());
      abrir();
      await screen.findByText('inviteLink.actions.signUp');
      expect(abrirEnLaApp()).not.toBeInTheDocument();
    });

    it('B9: si no existe, no', async () => {
      dispositivo.ios = true;
      sinSesion();
      casos.preview.mockRejectedValue(fallo('NOT_FOUND'));
      abrir();
      await screen.findByText('inviteLink.problems.NOT_FOUND');
      expect(abrirEnLaApp()).not.toBeInTheDocument();
    });

    it('B8: fuera del iPhone, no', async () => {
      sinSesion();
      casos.preview.mockResolvedValue(vista());
      abrir();
      await screen.findByText('inviteLink.actions.signUp');
      expect(abrirEnLaApp()).not.toBeInTheDocument();
    });

    it.each(['USED', 'CLOSED', 'FULL', 'REVOKED', 'ALREADY_PLAYING', 'RARO'])(
      'B10: con la invitación %s, no',
      async (state) => {
        dispositivo.ios = true;
        sinSesion();
        casos.preview.mockResolvedValue(vista({ state }));
        abrir();
        // Lo que dice la ficha de por qué no se puede usar (uno raro: el genérico)
        const clave = state === 'RARO' ? 'UNKNOWN' : state;
        await screen.findByText(`inviteLink.problems.${clave}`);
        expect(abrirEnLaApp()).not.toBeInTheDocument();
      },
    );

    it('B11: va tras los botones de entrar, para no empujar nada', async () => {
      dispositivo.ios = true;
      sinSesion();
      casos.preview.mockResolvedValue(vista());
      abrir();
      const crear = await screen.findByText('inviteLink.actions.signUp');
      const enlace = await screen.findByRole('link', {
        name: 'inviteLink.openInApp',
      });
      expect(
        crear.compareDocumentPosition(enlace) &
          globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    const insignia = () =>
      screen.queryByRole('link', { name: 'appStore.badgeAlt' });

    it.each(['OPEN', 'USED'])(
      'B12: en iOS fuera de la app, la insignia de la App Store (%s)',
      async (state) => {
        dispositivo.ios = true;
        sinSesion();
        casos.preview.mockResolvedValue(vista({ state }));
        abrir();
        const enlace = await screen.findByRole('link', {
          name: 'appStore.badgeAlt',
        });
        expect(enlace).toHaveAttribute(
          'href',
          'https://apps.apple.com/app/comeback-golf/id6842559469',
        );
      },
    );

    it('B13: dentro de la app, o fuera de iOS, sin la insignia', async () => {
      dispositivo.ios = true;
      dispositivo.app = true;
      sinSesion();
      casos.preview.mockResolvedValue(vista());
      const { unmount } = abrir();
      await screen.findByText('inviteLink.actions.signUp');
      expect(insignia()).not.toBeInTheDocument();
      unmount();
      dispositivo.ios = false;
      dispositivo.app = false;
      abrir();
      await screen.findByText('inviteLink.actions.signUp');
      expect(insignia()).not.toBeInTheDocument();
    });

    it('B13: si no existe, sin la insignia (la página de error no cambia)', async () => {
      dispositivo.ios = true;
      sinSesion();
      casos.preview.mockRejectedValue(fallo('NOT_FOUND'));
      abrir();
      await screen.findByText('inviteLink.problems.NOT_FOUND');
      expect(insignia()).not.toBeInTheDocument();
    });
  });
});
