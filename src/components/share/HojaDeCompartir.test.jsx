import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

/**
 * La hoja de compartir (ADR-069, casos F; artboard `movil-elegir-tema`).
 *
 *   #   | situación                                | qué se ve / qué pasa
 *   ----|------------------------------------------|----------------------------------------
 *   S1  | al abrir                                 | título según lo que se comparte, la
 *       |                                          | espera y el tema de la app elegido;
 *       |                                          | «Enviar» desactivado hasta la imagen
 *   S2  | con la imagen                            | la vista previa; «Enviar» activo
 *   S3  | tema oscuro en la app                    | se pide en oscuro
 *   S4  | elegir el otro tema                      | radio marcado
 *   S5  | «Enviar» / la hoja falla                 | envía / el enlace a la vista para
 *       |                                          | copiarlo con su propio toque
 *   S6  | «Copiar enlace»                          | copia y lo dice
 *   S7  | sin red                                  | «Enviar» desactivado y su aviso
 *   S8  | tope diario, 409, 404, 422, sin imagen   | su aviso, sin reintentar; el 404 de
 *       |                                          | una tarjeta: «no se puede compartir»
 *   S9  | otro fallo, sin red, imagen, por minuto  | su aviso y «Reintentar»
 *   S10 | la X, Escape                             | se cierra
 *   X1  | accesibilidad                            | axe sin nada
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (c) => c, i18n: { language: 'es' } }),
}));

const pantalla = vi.hoisted(() => ({ tema: 'claro', sinRed: false }));
vi.mock('../../hooks/useTema', () => ({
  useTema: () => ({ tema: pantalla.tema, alternar: () => {} }),
}));
vi.mock('../../hooks/useSinConexion', () => ({
  useSinConexion: () => pantalla.sinRed,
}));
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('../../utils/toast', () => ({ default: toast }));

const hoja = vi.hoisted(() => ({ actual: null, pedido: null }));
vi.mock('./useHojaDeCompartir', () => ({
  PROBLEMA_DE_LA_IMAGEN: 'IMAGE',
  SIN_IMAGEN: 'NO_IMAGE',
  useHojaDeCompartir: (opciones) => {
    hoja.pedido = opciones;
    return hoja.actual;
  },
}));

const { default: HojaDeCompartir } = await import('./HojaDeCompartir');

const estado = (extra = {}) => ({
  tema: 'light',
  elige: vi.fn(),
  lista: true,
  creando: false,
  problema: null,
  url: 'https://www.comebackgolf.com/c/x',
  vista: 'blob:claro',
  envia: vi.fn().mockResolvedValue('compartido'),
  copia: vi.fn().mockResolvedValue(true),
  reintenta: vi.fn(),
  ...extra,
});

const PETICION = { kind: 'SCORECARD', scope: 'QUICK_MATCH', targetId: 'q1' };
const MEMORIA = {};
const abrir = (onClose = vi.fn()) =>
  render(
    <HojaDeCompartir
      peticion={PETICION}
      que="SCORECARD"
      memoria={MEMORIA}
      onClose={onClose}
    />,
  );
const enviar = () => screen.getByRole('button', { name: 'share.sheet.send' });

beforeEach(() => {
  vi.clearAllMocks();
  pantalla.tema = 'claro';
  pantalla.sinRed = false;
  hoja.actual = estado();
});

describe('HojaDeCompartir', () => {
  it('S1: preparando, con el tema de la app y «Enviar» desactivado', () => {
    hoja.actual = estado({
      lista: false,
      vista: null,
      url: null,
      creando: true,
    });
    abrir();
    expect(
      screen.getByRole('dialog', { name: 'share.sheet.title.SCORECARD' }),
    ).toBeInTheDocument();
    expect(screen.getByText('share.sheet.preparing')).toBeInTheDocument();
    expect(enviar()).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'share.sheet.copy' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('radio', { name: 'share.sheet.light' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(hoja.pedido).toMatchObject({
      peticion: PETICION,
      temaInicial: 'light',
      idioma: 'es',
    });
    expect(hoja.pedido.memoria).toBe(MEMORIA);
  });

  it('S2: con la imagen, la vista previa y «Enviar» activo', () => {
    abrir();
    expect(screen.getByAltText('share.sheet.previewAlt')).toHaveAttribute(
      'src',
      'blob:claro',
    );
    expect(enviar()).toBeEnabled();
  });

  it('S3: en el tema oscuro de la app, se pide en oscuro', () => {
    pantalla.tema = 'oscuro';
    abrir();
    expect(hoja.pedido.temaInicial).toBe('dark');
  });

  it('S4: elegir el otro tema', () => {
    abrir();
    fireEvent.click(screen.getByRole('radio', { name: 'share.sheet.dark' }));
    expect(hoja.actual.elige).toHaveBeenCalledWith('dark');
  });

  it('S5: «Enviar» envía; si la hoja falla, enseña el enlace para copiarlo', async () => {
    hoja.actual = estado({ envia: vi.fn().mockResolvedValue('fallo') });
    abrir();
    await act(async () => fireEvent.click(enviar()));
    expect(hoja.actual.envia).toHaveBeenCalledTimes(1);
    const aviso = screen.getByRole('status');
    expect(aviso).toHaveTextContent('share.sheet.shareFailed');
    expect(aviso).toHaveTextContent('https://www.comebackgolf.com/c/x');
    // Copiar, con su propio toque (tras esperar a la hoja, Safari no deja)
    expect(
      screen.getByRole('button', { name: 'share.sheet.copy' }),
    ).toBeEnabled();
  });

  it('S5: compartido o cancelado, sin enlace a la vista', async () => {
    abrir();
    await act(async () => fireEvent.click(enviar()));
    expect(
      screen.queryByText('share.sheet.shareFailed'),
    ).not.toBeInTheDocument();
  });

  it('S6: «Copiar enlace»', async () => {
    abrir();
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'share.sheet.copy' })),
    );
    expect(toast.success).toHaveBeenCalledWith('share.sheet.copied');
  });

  it('S6: si no se puede copiar, lo dice', async () => {
    hoja.actual = estado({ copia: vi.fn().mockResolvedValue(false) });
    abrir();
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'share.sheet.copy' })),
    );
    expect(toast.error).toHaveBeenCalledWith('share.sheet.copyFailed');
  });

  it('S7: sin red, «Enviar» desactivado y su aviso', () => {
    pantalla.sinRed = true;
    abrir();
    expect(enviar()).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'share.sheet.problems.OFFLINE',
    );
  });

  it.each([
    ['LIMIT_REACHED'],
    ['NOT_AVAILABLE'],
    ['NOT_FOUND'],
    ['NOT_SUPPORTED'],
  ])('S8: %s, su aviso sin reintentar', (problema) => {
    hoja.actual = estado({ problema, lista: false, vista: null, url: null });
    render(
      <HojaDeCompartir
        peticion={PETICION}
        que="STANDINGS"
        memoria={{}}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      `share.sheet.problems.${problema}`,
    );
    expect(
      screen.queryByRole('button', { name: 'share.sheet.retry' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('share.sheet.preparing')).not.toBeInTheDocument();
  });

  it('S8: una tarjeta que la API no deja compartir lo dice así, sin reintentar', () => {
    hoja.actual = estado({
      problema: 'NOT_FOUND',
      lista: false,
      vista: null,
      url: null,
    });
    abrir();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'share.sheet.problems.CARD_NOT_SHAREABLE',
    );
    expect(
      screen.queryByRole('button', { name: 'share.sheet.retry' }),
    ).not.toBeInTheDocument();
  });

  it.each([['UNKNOWN'], ['OFFLINE'], ['IMAGE'], ['TOO_MANY_REQUESTS']])(
    'S9: %s, «Reintentar»',
    (problema) => {
      hoja.actual = estado({ problema, lista: false, vista: null });
      abrir();
      fireEvent.click(
        screen.getByRole('button', { name: 'share.sheet.retry' }),
      );
      expect(hoja.actual.reintenta).toHaveBeenCalledTimes(1);
    },
  );

  it.each([['UNKNOWN'], ['OFFLINE'], ['TOO_MANY_REQUESTS'], ['LIMIT_REACHED']])(
    'S9b: %s es un error: alerta en el color de error',
    (problema) => {
      hoja.actual = estado({ problema, lista: false, vista: null });
      abrir();
      expect(screen.getByRole('alert')).toHaveClass('text-error');
    },
  );

  it.each([
    ['IMAGE', true],
    ['NO_IMAGE', false],
  ])(
    'S9c: %s ya no es un error: aviso neutro sin alerta ni rojo; «Enviar» sigue',
    (problema, conReintento) => {
      hoja.actual = estado({ problema, lista: true, vista: null });
      abrir();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      const aviso = screen.getByText(`share.sheet.problems.${problema}`);
      expect(aviso).toHaveClass('text-tinta-suave');
      expect(aviso).not.toHaveClass('text-error');
      expect(aviso.className).not.toMatch(/error/);
      expect(enviar()).toBeEnabled();
      expect(
        screen.queryByRole('button', { name: 'share.sheet.retry' }) !== null,
      ).toBe(conReintento);
    },
  );

  it('S10: la X y Escape cierran', () => {
    const onClose = vi.fn();
    abrir(onClose);
    fireEvent.click(screen.getByRole('button', { name: 'share.sheet.close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('X1: accesibilidad', async () => {
    const { container } = abrir();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });
});
