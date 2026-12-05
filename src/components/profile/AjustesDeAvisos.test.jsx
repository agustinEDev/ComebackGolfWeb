import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../utils/toast', () => ({ default: toast }));

let avisos;
vi.mock('../../hooks/useAvisosDelMovil', () => ({
  useAvisosDelMovil: () => avisos,
}));

const { default: AjustesDeAvisos } = await import('./AjustesDeAvisos');

const conAvisos = (extra = {}) => {
  avisos = {
    disponible: true,
    permiso: 'concedido',
    activados: true,
    ocupado: false,
    activa: vi.fn().mockResolvedValue('activados'),
    desactiva: vi.fn().mockResolvedValue(true),
    abreAjustes: vi.fn(),
    ...extra,
  };
};

const interruptor = () => screen.getByTestId('interruptor-de-avisos');

describe('AjustesDeAvisos (casos 7 y 11)', () => {
  beforeEach(() => {
    toast.error.mockClear();
    conAvisos();
  });

  it('fuera de la app no hay ni grupo', () => {
    conAvisos({ disponible: false, permiso: null, activados: false });
    const { container } = render(<AjustesDeAvisos />);
    expect(container).toBeEmptyDOMElement();
  });

  it('encendido con el token guardado; apagarlo lo quita', async () => {
    render(<AjustesDeAvisos />);
    expect(interruptor()).toHaveAttribute('aria-checked', 'true');
    await act(async () => fireEvent.click(interruptor()));
    expect(avisos.desactiva).toHaveBeenCalled();
    expect(avisos.activa).not.toHaveBeenCalled();
  });

  it('si apagar falla, lo dice', async () => {
    avisos.desactiva.mockResolvedValue(false);
    render(<AjustesDeAvisos />);
    await act(async () => fireEvent.click(interruptor()));
    expect(toast.error).toHaveBeenCalledWith('avisos.falloAlApagar');
  });

  it('apagado y sin preguntar: encenderlo pide el permiso', async () => {
    conAvisos({ permiso: 'sin_preguntar', activados: false });
    render(<AjustesDeAvisos />);
    expect(interruptor()).toHaveAttribute('aria-checked', 'false');
    await act(async () => fireEvent.click(interruptor()));
    expect(avisos.activa).toHaveBeenCalled();
  });

  it('denegado en el sistema: lo dice y tocarlo abre los ajustes del móvil', async () => {
    conAvisos({ permiso: 'denegado', activados: false });
    render(<AjustesDeAvisos />);
    expect(screen.getByText('avisos.denegados')).toBeInTheDocument();
    await act(async () => fireEvent.click(interruptor()));
    expect(avisos.abreAjustes).toHaveBeenCalled();
    expect(avisos.activa).not.toHaveBeenCalled();
  });

  it('denegado al pedirlo: desde ahí lo dice', async () => {
    conAvisos({ permiso: 'sin_preguntar', activados: false });
    avisos.activa.mockResolvedValue('denegado');
    render(<AjustesDeAvisos />);
    await act(async () => fireEvent.click(interruptor()));
    expect(screen.getByText('avisos.denegados')).toBeInTheDocument();
  });

  it('si activar falla, lo dice', async () => {
    conAvisos({ permiso: 'sin_preguntar', activados: false });
    avisos.activa.mockResolvedValue('fallo');
    render(<AjustesDeAvisos />);
    await act(async () => fireEvent.click(interruptor()));
    expect(toast.error).toHaveBeenCalledWith('avisos.fallo');
  });
});
