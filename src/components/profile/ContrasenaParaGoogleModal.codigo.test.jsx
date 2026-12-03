import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import ContrasenaParaGoogleModal from './ContrasenaParaGoogleModal';

/**
 * La ventana sin contraseña: confirmar con el código del correo (ADR-061).
 *
 *   #    situación                                   | se espera
 *   K1   abierta, sin pedir el código                | solo «Enviar código»: ni campo ni «Continuar»
 *   K2   «Enviar código» va bien                     | a dónde ha ido, el campo y «Reenviar en 60 s»
 *   K3   escribir letras, espacios o más de 6        | solo quedan 6 números; «Continuar» con 6
 *   K4   «Continuar» con 6 números                   | alConfirmar recibe el código
 *   K5   pedirlo falla (clave)                       | la dice y sigue sin campo
 *   K6   pedirlo lanza                               | «no se ha podido mandar»
 *   K7   reenviar: tras 60 s se puede, y una vez     | otra petición, y la cuenta vuelve a 60
 *   K8   cerrar y abrir                              | otra vez sin pedir
 *   K9   la explicación, por proveedor y acción      | la del código
 *   K10  la respuesta de una petición tras cancelar  | no toca la ventana
 *   K11  la API dice que sí tiene contraseña         | pasa al campo de la contraseña con el aviso
 *   K12  sin correo                                  | «a tu correo»
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, opciones) =>
      opciones?.segundos !== undefined
        ? `${clave}:${opciones.segundos}`
        : opciones?.correo
          ? `${clave}:${opciones.correo}`
          : clave,
  }),
}));

afterEach(() => {
  vi.useRealTimers();
});

const C = 'edit.linkedAccounts';
const props = (extra = {}) => ({
  isOpen: true,
  onClose: vi.fn(),
  alConfirmar: vi.fn().mockResolvedValue(null),
  alPedirElCodigo: vi.fn().mockResolvedValue(null),
  conCodigo: true,
  correo: 'ana@example.com',
  ...extra,
});
const enviarCodigo = () =>
  screen.getByRole('button', {
    name: new RegExp(`${C}\\.(sendCode|sendingCode)`),
  });
const campo = () => screen.getByLabelText(`${C}.codeLabel`);
const continuar = () =>
  screen.queryByRole('button', {
    name: new RegExp(`${C}\\.(continue|unlink|checking)$`),
  });
const reenviar = () =>
  screen.getByRole('button', {
    name: new RegExp(`${C}\\.(resendCode|sendingCode)`),
  });

const pideYEspera = async () => {
  await act(async () => {
    fireEvent.click(enviarCodigo());
  });
};

describe('ContrasenaParaGoogleModal · con código (ADR-061)', () => {
  it('K1 Dada una cuenta sin contraseña, Cuando se abre, Entonces solo ofrece enviar el código', () => {
    render(<ContrasenaParaGoogleModal {...props()} />);

    expect(screen.getByText(`${C}.codeTitle`)).toBeInTheDocument();
    expect(enviarCodigo()).toBeEnabled();
    expect(screen.queryByLabelText(`${C}.codeLabel`)).toBeNull();
    expect(screen.queryByLabelText(`${C}.currentPassword`)).toBeNull();
    expect(continuar()).toBeNull();
  });

  it('K2 Cuando el código se manda, Entonces dice a dónde, pinta el campo y la espera para reenviar', async () => {
    const p = props();
    render(<ContrasenaParaGoogleModal {...p} />);

    await pideYEspera();

    expect(p.alPedirElCodigo).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('codigo-enviado-a')).toHaveTextContent(
      `${C}.codeSentTo:ana@example.com`,
    );
    expect(campo()).toHaveAttribute('inputmode', 'numeric');
    expect(campo()).toHaveAttribute('autocomplete', 'one-time-code');
    await waitFor(() => expect(campo()).toHaveFocus());
    expect(reenviar()).toBeDisabled();
    expect(reenviar()).toHaveTextContent(`${C}.resendCodeIn:60`);
    expect(continuar()).toBeDisabled();
  });

  it.each([
    ['letras y espacios', '12 a3-4b56', '123456'],
    ['más de 6', '12345678', '123456'],
    ['dígitos no ASCII', '١٢٣123', '123'],
  ])(
    'K3 Dado %s, Cuando se escribe, Entonces solo quedan los números',
    async (_caso, escrito, queda) => {
      render(<ContrasenaParaGoogleModal {...props()} />);
      await pideYEspera();

      fireEvent.change(campo(), { target: { value: escrito } });

      expect(campo()).toHaveValue(queda);
      if (queda.length === 6) expect(continuar()).toBeEnabled();
      else expect(continuar()).toBeDisabled();
    },
  );

  it('K4 Dados los 6 números, Cuando continúa, Entonces confirma con el código', async () => {
    const p = props();
    render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();
    fireEvent.change(campo(), { target: { value: '012345' } });

    await act(async () => {
      fireEvent.click(continuar());
    });

    expect(p.alConfirmar).toHaveBeenCalledWith('012345');
  });

  it('K4b Con 5 números, Intro no confirma', async () => {
    const p = props();
    render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();
    fireEvent.change(campo(), { target: { value: '01234' } });

    await act(async () => {
      fireEvent.submit(campo().closest('form'));
    });

    expect(p.alConfirmar).not.toHaveBeenCalled();
  });

  it('K5 Dado que pedirlo falla, Cuando se pide, Entonces lo dice y sigue sin campo', async () => {
    const p = props({
      alPedirElCodigo: vi.fn().mockResolvedValue(`${C}.codeTooMany`),
    });
    render(<ContrasenaParaGoogleModal {...p} />);

    await pideYEspera();

    expect(screen.getByRole('alert')).toHaveTextContent(`${C}.codeTooMany`);
    expect(screen.queryByLabelText(`${C}.codeLabel`)).toBeNull();
    expect(enviarCodigo()).toBeEnabled();
  });

  it('K6 Dado que pedirlo lanza, Cuando se pide, Entonces dice que no se ha podido mandar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = props({
      alPedirElCodigo: vi.fn().mockRejectedValue(new Error('x')),
    });
    render(<ContrasenaParaGoogleModal {...p} />);

    await pideYEspera();

    expect(screen.getByRole('alert')).toHaveTextContent(`${C}.codeNotSent`);
  });

  it('K7 Dado el código pedido, Cuando pasan 60 s, Entonces se puede reenviar una vez y vuelve a contar', async () => {
    vi.useFakeTimers();
    let suelta;
    const p = props();
    render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();

    await act(async () => {
      vi.advanceTimersByTime(59_000);
    });
    expect(reenviar()).toBeDisabled();
    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });
    expect(reenviar()).toBeEnabled();

    p.alPedirElCodigo.mockImplementation(
      () => new Promise((r) => (suelta = r)),
    );
    await act(async () => {
      fireEvent.click(reenviar());
      fireEvent.click(reenviar());
    });
    expect(p.alPedirElCodigo).toHaveBeenCalledTimes(2);
    await act(async () => suelta(null));
    expect(reenviar()).toHaveTextContent(`${C}.resendCodeIn:60`);
  });

  it('K8 Dado el código pedido, Cuando se cancela y se abre otra vez, Entonces vuelve a «Enviar código»', async () => {
    const p = props();
    const { rerender } = render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();
    fireEvent.change(campo(), { target: { value: '123' } });

    fireEvent.click(screen.getByRole('button', { name: `${C}.cancel` }));
    expect(p.onClose).toHaveBeenCalled();
    rerender(<ContrasenaParaGoogleModal {...p} isOpen={false} />);
    rerender(<ContrasenaParaGoogleModal {...p} isOpen />);

    expect(enviarCodigo()).toBeEnabled();
    expect(screen.queryByLabelText(`${C}.codeLabel`)).toBeNull();
  });

  it.each([
    ['google', 'vincular', `${C}.codeExplanation`],
    ['google', 'desvincular', `${C}.unlinkCodeExplanation`],
    ['apple', 'vincular', `${C}.codeExplanationApple`],
    ['apple', 'desvincular', `${C}.unlinkCodeExplanationApple`],
  ])('K9 %s, para %s: su explicación', (proveedor, para, clave) => {
    render(<ContrasenaParaGoogleModal {...props({ proveedor, para })} />);

    expect(screen.getByText(clave)).toBeInTheDocument();
  });

  it('K10 Dada una petición en curso, Cuando se cancela, Entonces su respuesta no toca la ventana', async () => {
    let suelta;
    const p = props({
      alPedirElCodigo: vi.fn(() => new Promise((r) => (suelta = r))),
    });
    const { rerender } = render(<ContrasenaParaGoogleModal {...p} />);
    await act(async () => {
      fireEvent.click(enviarCodigo());
    });
    fireEvent.click(screen.getByRole('button', { name: `${C}.cancel` }));
    rerender(<ContrasenaParaGoogleModal {...p} isOpen={false} />);
    rerender(<ContrasenaParaGoogleModal {...p} isOpen />);

    await act(async () => suelta(`${C}.codeTooMany`));

    expect(screen.queryByRole('alert')).toBeNull();
    expect(enviarCodigo()).toBeEnabled();
  });

  it('K11 Dado que la API dice que tiene contraseña, Cuando pasa a pedirla, Entonces el campo es el de la contraseña con el aviso', async () => {
    const p = props({
      alPedirElCodigo: vi.fn().mockResolvedValue(`${C}.codeHasPassword`),
    });
    const { rerender } = render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();

    rerender(<ContrasenaParaGoogleModal {...p} conCodigo={false} />);

    expect(screen.getByLabelText(`${C}.currentPassword`)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(`${C}.codeHasPassword`);
    expect(screen.getByText(`${C}.passwordTitle`)).toBeInTheDocument();
  });

  it('K12 Sin correo, Cuando se manda, Entonces dice «a tu correo»', async () => {
    render(<ContrasenaParaGoogleModal {...props({ correo: undefined })} />);

    await pideYEspera();

    expect(screen.getByTestId('codigo-enviado-a')).toHaveTextContent(
      `${C}.codeSent`,
    );
  });
});
