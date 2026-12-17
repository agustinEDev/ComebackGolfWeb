import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

/**
 * La hoja de compartir (ADR-068, casos F; artboard `movil-elegir-tema`).
 *
 *   #   | situación                                | qué se ve / qué pasa
 *   ----|------------------------------------------|----------------------------------------
 *   S1  | al abrir                                 | título según lo que se comparte, la
 *       |                                          | espera y el tema de la app elegido;
 *       |                                          | «Enviar» desactivado hasta la imagen
 *   S2  | con la imagen                            | la vista previa; «Enviar» activo
 *   S3  | tema oscuro en la app                    | se pide en oscuro
 *   S4  | elegir el otro tema                      | radio marcado
 *   S5  | «Enviar» / la hoja falla y se copia      | envía; aviso de enlace copiado
 *   S6  | «Copiar enlace»                          | copia y lo dice
 *   S7  | sin red                                  | «Enviar» desactivado y su aviso
 *   S8  | 429 / 409                                | su aviso, sin reintentar
 *   S9  | otro fallo                               | su aviso y «Reintentar»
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
const abrir = (onClose = vi.fn()) =>
  render(
    <HojaDeCompartir peticion={PETICION} que="SCORECARD" onClose={onClose} />,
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

  it('S5: «Enviar» envía; si la hoja falla y se copia, lo dice', async () => {
    hoja.actual = estado({ envia: vi.fn().mockResolvedValue('copiado') });
    abrir();
    await act(async () => fireEvent.click(enviar()));
    expect(hoja.actual.envia).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith('share.sheet.shareFailed');
  });

  it('S5: si tampoco se puede copiar, el aviso de error', async () => {
    hoja.actual = estado({ envia: vi.fn().mockResolvedValue('sinCopiar') });
    abrir();
    await act(async () => fireEvent.click(enviar()));
    expect(toast.error).toHaveBeenCalledWith('share.sheet.copyFailed');
  });

  it('S5: compartido o cancelado, sin aviso', async () => {
    abrir();
    await act(async () => fireEvent.click(enviar()));
    expect(toast.info).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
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

  it.each([['LIMIT_REACHED'], ['NOT_AVAILABLE'], ['NOT_FOUND']])(
    'S8: %s, su aviso sin reintentar',
    (problema) => {
      hoja.actual = estado({ problema, lista: false, vista: null, url: null });
      abrir();
      expect(screen.getByRole('alert')).toHaveTextContent(
        `share.sheet.problems.${problema}`,
      );
      expect(
        screen.queryByRole('button', { name: 'share.sheet.retry' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText('share.sheet.preparing'),
      ).not.toBeInTheDocument();
    },
  );

  it.each([['UNKNOWN'], ['OFFLINE'], ['IMAGE']])(
    'S9: %s, su aviso y «Reintentar»',
    (problema) => {
      hoja.actual = estado({ problema, lista: false, vista: null });
      abrir();
      fireEvent.click(
        screen.getByRole('button', { name: 'share.sheet.retry' }),
      );
      expect(hoja.actual.reintenta).toHaveBeenCalledTimes(1);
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
