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
});
