import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../../hooks/usePreferenciasDeLaCuenta', () => ({
  usePreferenciasDeLaCuenta: vi.fn(),
}));
vi.mock('../../hooks/useNumeroDelIcono', () => ({
  useNumeroDelIcono: vi.fn(),
}));
vi.mock('../../hooks/useAvisosDelMovil', () => ({
  useTokenAlAbrir: vi.fn(),
}));
const refrescoAlAbrir = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/useRefrescoDelHandicapAlAbrir', () => ({
  useRefrescoDelHandicapAlAbrir: refrescoAlAbrir,
}));
vi.mock('./PreguntaDeAvisosAlAbrir', () => ({
  default: () => <div data-testid="pregunta-al-abrir" />,
}));

const { default: CuentaEnSegundoPlano } =
  await import('./CuentaEnSegundoPlano');

describe('CuentaEnSegundoPlano', () => {
  it('monta la pregunta de los avisos al abrir con lo demás de la cuenta (ADR-019)', () => {
    render(<CuentaEnSegundoPlano />);
    expect(screen.getByTestId('pregunta-al-abrir')).toBeInTheDocument();
  });

  // Entrar por cualquier camino o abrir con la sesión ya abierta refresca el
  // hándicap, en cualquier ruta (21 dic 2026, CASOS.md H5)
  it('monta el refresco del hándicap al entrar y al abrir', () => {
    render(<CuentaEnSegundoPlano />);
    expect(refrescoAlAbrir).toHaveBeenCalled();
  });
});
