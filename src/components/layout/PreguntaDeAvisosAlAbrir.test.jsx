import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
} from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';

// La pantalla de los avisos al abrir la app (web ADR-019). Los casos C* son
// los de la tabla del informe; las condiciones sueltas (P*) y las rutas (R*)
// se prueban con la regla pura en `utils/preguntaDeAvisosAlAbrir.test.js`

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k, ready: true }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../utils/toast', () => ({ default: toast }));

let sesion;
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => sesion }));

let avisos;
vi.mock('../../hooks/useAvisosDelMovil', () => ({
  useAvisosDelMovil: () => avisos,
}));

// Ya descargado: el diferido resuelve al momento en todas las pruebas
await import('./DialogoDeAvisos');
const {
  default: PreguntaDeAvisosAlAbrir,
  ESPERA_ANTES_DE_PREGUNTAR_MS,
  olvidaLasPreguntasDeEstaCarga,
} = await import('./PreguntaDeAvisosAlAbrir');

const conAvisos = (extra = {}) => {
  avisos = {
    disponible: true,
    cuenta: 'u-1',
    permiso: 'sin_preguntar',
    eleccion: null,
    aplazada: false,
    activados: false,
    ocupado: false,
    activa: vi.fn().mockResolvedValue('activados'),
    aplaza: vi.fn(),
    desactiva: vi.fn(),
    abreAjustes: vi.fn(),
    ...extra,
  };
};

// Navegar desde dentro, como haría el usuario
let navega;
const Navegador = () => {
  navega = useNavigate();
  return null;
};

const pinta = (ruta = '/dashboard') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Navegador />
      <PreguntaDeAvisosAlAbrir />
    </MemoryRouter>,
  );

const pasa = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
// Lo que tarda en salir: la espera, y la descarga diferida del diálogo
const esperaASalir = async () => {
  // La descarga del diálogo va antes de la espera
  await pasa(50);
  await pasa(ESPERA_ANTES_DE_PREGUNTAR_MS + 10);
  await pasa(50);
};
const dialogo = () => screen.queryByRole('dialog');

// Un diálogo de la aplicación abierto, como los de `ModalShell`
const abreOtroDialogo = () => {
  const otro = document.createElement('div');
  otro.setAttribute('role', 'dialog');
  otro.setAttribute('aria-modal', 'true');
  otro.id = 'otro-dialogo';
  document.body.appendChild(otro);
  return otro;
};

describe('PreguntaDeAvisosAlAbrir', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });
    sesion = { user: { id: 'u-1' }, sinConfirmar: false };
    conAvisos();
    olvidaLasPreguntasDeEstaCarga();
    // Un almacenamiento por prueba: los 7 días de una no pasan a la siguiente
    const datos = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (datos.has(k) ? datos.get(k) : null),
      setItem: (k, v) => datos.set(k, String(v)),
      removeItem: (k) => datos.delete(k),
    });
    toast.success.mockReset();
    toast.error.mockReset();
  });
  afterEach(() => {
    cleanup();
    document.getElementById('otro-dialogo')?.remove();
    document.getElementById('arranque')?.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('C1: con todo a favor sale, tras la espera, como diálogo con su título y su texto', async () => {
    pinta();
    expect(dialogo()).toBeNull();
    await esperaASalir();
    const d = dialogo();
    expect(d).not.toBeNull();
    expect(d).toHaveAttribute('aria-modal', 'true');
    const titulo = document.getElementById(d.getAttribute('aria-labelledby'));
    expect(titulo).toHaveTextContent('avisos.alAbrir.titulo');
    const texto = document.getElementById(d.getAttribute('aria-describedby'));
    expect(texto).toHaveTextContent('avisos.alAbrir.intro');
    for (const k of [
      'avisos.alAbrir.torneos',
      'avisos.alAbrir.amigos',
      'avisos.alAbrir.salidaYResultados',
      'avisos.alAbrir.pendiente',
      'avisos.alAbrir.noche',
    ])
      expect(screen.getByText(k)).toBeInTheDocument();
  });

  it('C1: el foco entra en «Continuar»', async () => {
    pinta();
    await esperaASalir();
    expect(
      screen.getByRole('button', { name: 'avisos.alAbrir.continuar' }),
    ).toHaveFocus();
  });

  it('C2: sin el plugin (navegador o PWA) no sale nunca', async () => {
    conAvisos({ disponible: false, permiso: null });
    pinta();
    await esperaASalir();
    expect(dialogo()).toBeNull();
  });

  it('C3: con la sesión sin confirmar espera; al confirmarse, sale', async () => {
    sesion = { user: { id: 'u-1' }, sinConfirmar: true };
    const { rerender } = pinta();
    await esperaASalir();
    expect(dialogo()).toBeNull();
    sesion = { user: { id: 'u-1' }, sinConfirmar: false };
    rerender(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Navegador />
        <PreguntaDeAvisosAlAbrir />
      </MemoryRouter>,
    );
    await esperaASalir();
    expect(dialogo()).not.toBeNull();
  });

  it.each([['concedido'], ['denegado'], [null]])(
    'C4: con el permiso %s no sale',
    async (permiso) => {
      conAvisos({ permiso });
      pinta();
      await esperaASalir();
      expect(dialogo()).toBeNull();
    },
  );

  it('C5: la cuenta que los apagó en este móvil no la ve', async () => {
    conAvisos({ eleccion: 'apagados' });
    pinta();
    await esperaASalir();
    expect(dialogo()).toBeNull();
  });

  it('C6: aplazada (el «Ahora no» de la tarjeta o de aquí) no sale', async () => {
    conAvisos({ aplazada: true });
    pinta();
    await esperaASalir();
    expect(dialogo()).toBeNull();
  });

  it('C7: en una página pública espera; al llegar a una privada, sale', async () => {
    pinta('/start');
    await esperaASalir();
    expect(dialogo()).toBeNull();
    await act(async () => navega('/dashboard'));
    await esperaASalir();
    expect(dialogo()).not.toBeNull();
  });

  it('C8: en la anotación espera; al salir de ella, sale', async () => {
    pinta('/player/matches/m1/scoring');
    await esperaASalir();
    expect(dialogo()).toBeNull();
    await act(async () => navega('/competitions'));
    await esperaASalir();
    expect(dialogo()).not.toBeNull();
  });

  it('C9: si se va a una ruta donde no cabe durante la espera, no sale', async () => {
    pinta('/dashboard');
    await pasa(ESPERA_ANTES_DE_PREGUNTAR_MS / 2);
    await act(async () => navega('/player/matches/m1/scoring'));
    await esperaASalir();
    expect(dialogo()).toBeNull();
  });

  it('C10: con otro diálogo abierto espera; al cerrarse, sale', async () => {
    const otro = abreOtroDialogo();
    pinta();
    await esperaASalir();
    expect(screen.queryAllByRole('dialog')).toHaveLength(1);
    await act(async () => otro.remove());
    await esperaASalir();
    expect(dialogo()).not.toBeNull();
  });

  it('C11: si se abre otro diálogo durante la espera, no se pone encima', async () => {
    pinta();
    await pasa(ESPERA_ANTES_DE_PREGUNTAR_MS / 2);
    const otro = abreOtroDialogo();
    await esperaASalir();
    expect(screen.queryAllByRole('dialog')).toHaveLength(1);
    await act(async () => otro.remove());
    await esperaASalir();
    expect(screen.queryAllByRole('dialog')).toHaveLength(1);
    expect(dialogo()).not.toBe(otro);
  });

  it('C12: con la cortina del arranque puesta espera; al quitarse, sale', async () => {
    const cortina = document.createElement('div');
    cortina.id = 'arranque';
    document.body.appendChild(cortina);
    pinta();
    await esperaASalir();
    expect(dialogo()).toBeNull();
    await act(async () => cortina.remove());
    await esperaASalir();
    expect(dialogo()).not.toBeNull();
  });

  it('C13: «Continuar» la cierra y lanza el mismo «Activar» de la tarjeta; concedido avisa', async () => {
    pinta();
    await esperaASalir();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'avisos.alAbrir.continuar' }),
      );
    });
    expect(dialogo()).toBeNull();
    expect(avisos.activa).toHaveBeenCalledTimes(1);
    expect(avisos.aplaza).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('avisos.activados');
  });

  it('C14: «Continuar» dos veces seguidas pregunta una sola vez', async () => {
    pinta();
    await esperaASalir();
    const boton = screen.getByRole('button', {
      name: 'avisos.alAbrir.continuar',
    });
    await act(async () => {
      fireEvent.click(boton);
      fireEvent.click(boton);
    });
    expect(avisos.activa).toHaveBeenCalledTimes(1);
  });

  it('C15: denegado: se cierra sin decir nada más (la tarjeta y el perfil ya explican Ajustes)', async () => {
    avisos.activa.mockResolvedValue('denegado');
    pinta();
    await esperaASalir();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'avisos.alAbrir.continuar' }),
      );
    });
    expect(dialogo()).toBeNull();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('C16: si falla guardar, el mismo aviso de error que la tarjeta', async () => {
    avisos.activa.mockResolvedValue('fallo');
    pinta();
    await esperaASalir();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'avisos.alAbrir.continuar' }),
      );
    });
    expect(toast.error).toHaveBeenCalledWith('avisos.fallo');
  });

  it('C17: «Ahora no» la cierra y aplaza 30 días (el de la tarjeta), sin preguntar al sistema', async () => {
    pinta();
    await esperaASalir();
    fireEvent.click(
      screen.getByRole('button', { name: 'avisos.alAbrir.ahoraNo' }),
    );
    expect(dialogo()).toBeNull();
    expect(avisos.aplaza).toHaveBeenCalledTimes(1);
    expect(avisos.activa).not.toHaveBeenCalled();
  });

  it('C18: Escape es «Ahora no»', async () => {
    pinta();
    await esperaASalir();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialogo()).toBeNull();
    expect(avisos.aplaza).toHaveBeenCalledTimes(1);
    expect(avisos.activa).not.toHaveBeenCalled();
  });

  it('C19: tocar fuera es «Ahora no»', async () => {
    pinta();
    await esperaASalir();
    const fondo = dialogo();
    fireEvent.mouseDown(fondo, { button: 0 });
    fireEvent.mouseUp(fondo, { button: 0 });
    fireEvent.click(fondo);
    expect(dialogo()).toBeNull();
    expect(avisos.aplaza).toHaveBeenCalledTimes(1);
  });

  it('C20: una vez por carga: cerrada, no vuelve al navegar ni al volver a montarse', async () => {
    // Sin almacenamiento el aplazamiento no se guarda: aun así, no se repite
    pinta();
    await esperaASalir();
    fireEvent.click(
      screen.getByRole('button', { name: 'avisos.alAbrir.ahoraNo' }),
    );
    await act(async () => navega('/feed'));
    await esperaASalir();
    expect(dialogo()).toBeNull();
    cleanup();
    pinta();
    await esperaASalir();
    expect(dialogo()).toBeNull();
  });

  it('C21: otra cuenta en la misma carga tiene su propia pregunta', async () => {
    pinta();
    await esperaASalir();
    fireEvent.click(
      screen.getByRole('button', { name: 'avisos.alAbrir.ahoraNo' }),
    );
    cleanup();
    sesion = { user: { id: 'u-2' }, sinConfirmar: false };
    conAvisos({ cuenta: 'u-2' });
    pinta();
    await esperaASalir();
    expect(dialogo()).not.toBeNull();
  });
});
