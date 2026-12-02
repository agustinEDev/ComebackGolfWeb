import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import ReportPlayerModal from './ReportPlayerModal';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

/**
 * La ventana de «Denunciar» en el perfil de otro jugador (1 dic 2026).
 *
 *   #   | qué se hace                           | qué pasa
 *   ----|---------------------------------------|----------------------------------------------
 *   M1  | se abre                               | «Denunciar a {nombre}», los 5 motivos, el texto
 *       |                                       | opcional (máx. 500, con contador)
 *   M2  | «Enviar» sin motivo                   | «Elige un motivo», sin enviar
 *   M3  | motivo y texto                        | manda {reason, details}; al ir bien, `alEnviarse`
 *   M4  | 429                                   | «Has enviado muchas denuncias hoy…» dentro;
 *       |                                       | no se cierra
 *   M5  | 404 / otro                            | su aviso dentro
 *   M6  | tocar el fondo o Escape               | se cierra
 *   M7  | se cierra y se vuelve a abrir         | empieza de cero
 *   M8  | accesibilidad                         | axe sin nada, también con un error
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, v) => (v?.name ? `${clave} ${v.name}` : clave),
    i18n: { language: 'es' },
  }),
}));

const fallo = (status, errorCode = null) =>
  Object.assign(new Error('x'), { status, errorCode });

let alEnviar;
let alEnviarse;
let onClose;

const props = (extra = {}) => ({
  isOpen: true,
  nombre: 'Ana',
  onClose,
  alEnviar,
  alEnviarse,
  ...extra,
});

beforeEach(() => {
  alEnviar = vi.fn().mockResolvedValue(undefined);
  alEnviarse = vi.fn();
  onClose = vi.fn();
});

const elige = (motivo) =>
  fireEvent.click(screen.getByLabelText(`report.reasons.${motivo}`));
const envia = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'report.send' }));
  });
};

describe('ReportPlayerModal', () => {
  it('M1: título con el nombre, cinco motivos y el texto opcional', () => {
    render(<ReportPlayerModal {...props()} />);

    const dialogo = screen.getByRole('dialog');
    expect(dialogo).toHaveAccessibleName('report.title Ana');
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    for (const motivo of [
      'INAPPROPRIATE_PHOTO',
      'OFFENSIVE_NAME',
      'IMPERSONATION',
      'HARASSMENT',
      'OTHER',
    ])
      expect(
        screen.getByLabelText(`report.reasons.${motivo}`),
      ).toBeInTheDocument();
    const texto = screen.getByLabelText('report.detailsLabel');
    expect(texto).toHaveAttribute('maxLength', '500');
    expect(screen.getByText('0/500')).toBeInTheDocument();

    fireEvent.change(texto, { target: { value: 'Usa mi foto' } });

    expect(screen.getByText('11/500')).toBeInTheDocument();
  });

  it('M2: sin motivo no envía', async () => {
    render(<ReportPlayerModal {...props()} />);

    await envia();

    expect(alEnviar).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'report.errors.reasonRequired',
    );
  });

  it('M3: manda el motivo y el texto; al ir bien, avisa', async () => {
    render(<ReportPlayerModal {...props()} />);

    elige('IMPERSONATION');
    fireEvent.change(screen.getByLabelText('report.detailsLabel'), {
      target: { value: 'Dice que es mi hermano' },
    });
    await envia();

    expect(alEnviar).toHaveBeenCalledWith({
      reason: 'IMPERSONATION',
      details: 'Dice que es mi hermano',
    });
    expect(alEnviarse).toHaveBeenCalledTimes(1);
  });

  it('M3b: sin texto, solo el motivo', async () => {
    render(<ReportPlayerModal {...props()} />);

    elige('OFFENSIVE_NAME');
    await envia();

    expect(alEnviar).toHaveBeenCalledWith({
      reason: 'OFFENSIVE_NAME',
      details: null,
    });
  });

  it.each([
    ['M4', fallo(429, 'REPORT_LIMIT_REACHED'), 'report.errors.limit'],
    ['M5', fallo(404), 'report.errors.notFound'],
    ['M5', fallo(500), 'report.errors.generic'],
  ])('%s: el aviso, dentro y sin cerrar', async (_c, error, clave) => {
    alEnviar.mockRejectedValue(error);
    render(<ReportPlayerModal {...props()} />);

    elige('HARASSMENT');
    await envia();

    expect(screen.getByRole('alert')).toHaveTextContent(clave);
    expect(alEnviarse).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('M6: tocar el fondo cierra', () => {
    render(<ReportPlayerModal {...props()} />);

    const fondo = screen.getByTestId('denunciar-jugador');
    // El gesto entero en el fondo, como en el armazón
    fireEvent.mouseDown(fondo);
    fireEvent.mouseUp(fondo);
    fireEvent.click(fondo);

    expect(onClose).toHaveBeenCalled();
  });

  it('M6: Escape cierra', () => {
    render(<ReportPlayerModal {...props()} />);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalled();
  });

  it('M6: «Cancelar» cierra', () => {
    render(<ReportPlayerModal {...props()} />);

    fireEvent.click(screen.getByRole('button', { name: 'report.cancel' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('M7: al volver a abrirla empieza de cero', async () => {
    alEnviar.mockRejectedValue(fallo(429));
    const { rerender } = render(<ReportPlayerModal {...props()} />);
    elige('OTHER');
    fireEvent.change(screen.getByLabelText('report.detailsLabel'), {
      target: { value: 'algo' },
    });
    await envia();

    rerender(<ReportPlayerModal {...props({ isOpen: false })} />);
    rerender(<ReportPlayerModal {...props()} />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('report.detailsLabel')).toHaveValue('');
    expect(screen.getByLabelText('report.reasons.OTHER')).not.toBeChecked();
  });

  it('M8: accesibilidad, también con un error', async () => {
    render(<ReportPlayerModal {...props()} />);
    expect(await violacionesDeAccesibilidad()).toEqual([]);

    await envia();
    expect(await violacionesDeAccesibilidad()).toEqual([]);
  });

  it('M9: salir con una denuncia enviándose no avisa después en otra pantalla', async () => {
    let suelta;
    alEnviar.mockReturnValue(new Promise((r) => (suelta = r)));
    const { unmount } = render(<ReportPlayerModal {...props()} />);
    elige('OTHER');
    await envia();

    unmount();
    await act(async () => suelta());

    expect(alEnviarse).not.toHaveBeenCalled();
  });

  it('M10: sin motivo, el grupo de motivos se marca inválido; al elegir, deja de estarlo', async () => {
    render(<ReportPlayerModal {...props()} />);
    const grupo = screen.getByRole('radiogroup');
    expect(grupo).not.toHaveAttribute('aria-invalid', 'true');

    await envia();
    expect(grupo).toHaveAttribute('aria-invalid', 'true');

    elige('OTHER');
    expect(grupo).not.toHaveAttribute('aria-invalid', 'true');
  });
});
