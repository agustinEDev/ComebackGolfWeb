import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';

// Segunda revisión (8 dic 2026): cierre sin aplazar si deja de hacer falta,
// volver a preguntar tras desmontarse sin respuesta, comprobación al disparar,
// los 7 días tras una pregunta sin respuesta y las migas de Sentry
// Si los textos de `feed` ya llegaron (la configuración no suspende)
const textos = vi.hoisted(() => ({ listos: true }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k, ready: textos.listos }),
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
const sesion = { user: { id: 'u-1' }, sinConfirmar: false };
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => sesion }));
let avisos;
vi.mock('../../hooks/useAvisosDelMovil', () => ({
  useAvisosDelMovil: () => avisos,
}));
const miga = vi.hoisted(() => vi.fn());
vi.mock('../../utils/sentryHelpers', () => ({ anotaUnaMiga: miga }));

await import('./DialogoDeAvisos');
const {
  default: PreguntaDeAvisosAlAbrir,
  ESPERA_ANTES_DE_PREGUNTAR_MS,
  olvidaLasPreguntasDeEstaCarga,
} = await import('./PreguntaDeAvisosAlAbrir');
const { DIAS_TRAS_UNA_PREGUNTA_SIN_RESPUESTA } =
  await import('../../utils/preferenciaDeAvisos');

const almacen = () => {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
  };
};
const conAvisos = (extra = {}) => {
  avisos = {
    disponible: true,
    cuenta: 'u-1',
    permiso: 'sin_preguntar',
    eleccion: null,
    aplazada: false,
    activa: vi.fn().mockResolvedValue('activados'),
    aplaza: vi.fn(),
    ...extra,
  };
};
const arbol = () => (
  <MemoryRouter initialEntries={['/dashboard']}>
    <PreguntaDeAvisosAlAbrir />
  </MemoryRouter>
);
const pasa = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const esperaASalir = async () => {
  await pasa(50);
  await pasa(ESPERA_ANTES_DE_PREGUNTAR_MS + 10);
  await pasa(50);
};
const nuestro = () => screen.queryByTestId('dialogo-de-avisos');
const continuar = () =>
  act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'avisos.alAbrir.continuar' }),
    );
  });

describe('PreguntaDeAvisosAlAbrir · segunda revisión', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });
    vi.stubGlobal('localStorage', almacen());
    olvidaLasPreguntasDeEstaCarga();
    conAvisos();
    miga.mockReset();
    textos.listos = true;
  });
  afterEach(() => {
    cleanup();
    document.getElementById('otro-dialogo')?.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    ['el permiso pasa a concedido (en los Ajustes)', { permiso: 'concedido' }],
    ['la cuenta los apaga', { eleccion: 'apagados' }],
  ])('C24: abierta, si %s se cierra sin aplazar', async (_c, cambio) => {
    const { rerender } = render(arbol());
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
    conAvisos(cambio);
    rerender(arbol());
    expect(nuestro()).toBeNull();
    expect(avisos.aplaza).not.toHaveBeenCalled();
    await esperaASalir();
    expect(nuestro()).toBeNull();
  });

  it('C25: desmontada abierta y sin respuesta (sesión cerrada), al volver pregunta otra vez', async () => {
    render(arbol());
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
    cleanup();
    render(arbol());
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
  });

  it('C26: un diálogo que pasa a modal durante la espera (por atributo) la para; sale al quitarse', async () => {
    const otro = document.createElement('div');
    otro.id = 'otro-dialogo';
    otro.setAttribute('role', 'dialog');
    document.body.appendChild(otro);
    render(arbol());
    await pasa(50);
    await pasa(ESPERA_ANTES_DE_PREGUNTAR_MS / 2);
    otro.setAttribute('aria-modal', 'true');
    await esperaASalir();
    expect(nuestro()).toBeNull();
    await act(async () => otro.remove());
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
  });

  it('C30: al acabar la espera mira otra vez: aunque el vigía no lo viera, no se pone encima', async () => {
    // Un vigía que no avisa nunca: lo que se abra no lo ve
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    render(arbol());
    await pasa(50);
    await pasa(ESPERA_ANTES_DE_PREGUNTAR_MS / 2);
    const otro = document.createElement('div');
    otro.id = 'otro-dialogo';
    otro.setAttribute('role', 'dialog');
    otro.setAttribute('aria-modal', 'true');
    document.body.appendChild(otro);
    await esperaASalir();
    expect(nuestro()).toBeNull();
  });

  // CodeRabbit: sin los textos, no empieza la espera (saldría vacía)
  it('C31: espera a que lleguen los textos de feed', async () => {
    textos.listos = false;
    const { rerender } = render(arbol());
    await esperaASalir();
    expect(nuestro()).toBeNull();
    textos.listos = true;
    rerender(arbol());
    // Llegan: empieza su espera, no sale de golpe
    expect(nuestro()).toBeNull();
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
  });

  // CodeRabbit: con un «Activar» en curso (la tarjeta), ni se abre ni pregunta
  it('C32: con una activación en curso espera; al acabar, sale', async () => {
    conAvisos({ ocupado: true });
    const { rerender } = render(arbol());
    await esperaASalir();
    expect(nuestro()).toBeNull();
    conAvisos({ ocupado: false });
    rerender(arbol());
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
  });

  it('C33: «Continuar» con una activación ya en curso no vuelve a preguntar', async () => {
    const { rerender } = render(arbol());
    await esperaASalir();
    const activa = avisos.activa;
    avisos = { ...avisos, ocupado: true };
    rerender(arbol());
    await continuar();
    expect(activa).not.toHaveBeenCalled();
  });

  it('C27: «Continuar» sin respuesta del sistema: no vuelve hasta pasados 7 días', async () => {
    avisos.activa.mockResolvedValue('fallo');
    render(arbol());
    await esperaASalir();
    await continuar();
    // Otra apertura de la app (otra carga)
    cleanup();
    olvidaLasPreguntasDeEstaCarga();
    render(arbol());
    await esperaASalir();
    expect(nuestro()).toBeNull();
    cleanup();
    olvidaLasPreguntasDeEstaCarga();
    vi.setSystemTime(
      Date.now() + DIAS_TRAS_UNA_PREGUNTA_SIN_RESPUESTA * 24 * 3600 * 1000 + 1,
    );
    render(arbol());
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
  });

  it.each([['activados'], ['denegado']])(
    'C28: con respuesta (%s) no se apunta la espera de 7 días',
    async (resultado) => {
      avisos.activa.mockResolvedValue(resultado);
      render(arbol());
      await esperaASalir();
      await continuar();
      cleanup();
      olvidaLasPreguntasDeEstaCarga();
      render(arbol());
      await esperaASalir();
      // El hook (simulado) sigue diciendo «sin preguntar»: sale otra vez
      expect(nuestro()).not.toBeNull();
    },
  );

  it('C29: migas de Sentry con el resultado, sin datos de la cuenta', async () => {
    avisos.activa.mockResolvedValue('denegado');
    render(arbol());
    await esperaASalir();
    expect(miga).toHaveBeenCalledWith('avisos.alAbrir', 'mostrada');
    await continuar();
    expect(miga).toHaveBeenCalledWith('avisos.alAbrir', 'continuar', {
      resultado: 'denegado',
    });
    cleanup();
    olvidaLasPreguntasDeEstaCarga();
    render(arbol());
    await esperaASalir();
    fireEvent.click(
      screen.getByRole('button', { name: 'avisos.alAbrir.ahoraNo' }),
    );
    expect(miga).toHaveBeenCalledWith('avisos.alAbrir', 'ahoraNo');
    expect(JSON.stringify(miga.mock.calls)).not.toContain('u-1');
  });
});
