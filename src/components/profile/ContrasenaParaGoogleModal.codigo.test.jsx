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
 *   K13  falla lo de después de confirmar (gastado)  | borra el código, vuelve a «Enviar código»
 *                                                    | con la espera; el aviso y «ya se ha usado»
 *   K14  un código pedido hace 20 s                  | abre en su campo; reenviar en 40 s
 *   K15  uno pedido hace 90 s                        | abre en su campo; reenviar ya
 *   K16  la comprobación lanza con el código         | «no se ha podido comprobar el código»
 *   K17  pegar «123 456» o «123-456»                 | 123456 (sin maxLength que corte)
 *   K18  pasa a la contraseña con la ventana abierta | el foco va a su campo
 *   K19  gastado y el aviso ya dice «pide otro»      | sin repetir «ya se ha usado»
 *   K21  el reloj salta (pestaña en segundo plano)   | al volver a verse, la espera se recalcula
 *        sin que corran los intervalos              | con la hora: reenviar ya
 *   K20  ya confirmado (marca viva)                  | sin campo ni «Enviar código»; continuar
 *                                                    | manda texto vacío; un fallo no gastado
 *                                                    | deja reintentar; uno gastado, a pedir otro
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

  it('K13 Dado que falla lo de después de confirmar, Cuando vuelve, Entonces el código gastado se borra y hay que pedir otro', async () => {
    const p = props({
      alConfirmar: vi.fn().mockResolvedValue({
        clave: 'auth:apple.linkError',
        codigoGastado: true,
      }),
    });
    render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();
    fireEvent.change(campo(), { target: { value: '123456' } });

    await act(async () => {
      fireEvent.click(continuar());
    });

    expect(screen.queryByLabelText(`${C}.codeLabel`)).toBeNull();
    expect(continuar()).toBeNull();
    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('auth:apple.linkError');
    expect(alerta).toHaveTextContent(`${C}.codeSpent`);
    // La espera para reenviar sigue: el botón la dice y no deja pedir aún; el
    // foco, en él
    const boton = screen.getByRole('button', {
      name: new RegExp(`${C}\\.resendCodeIn`),
    });
    expect(boton).toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(boton).toHaveFocus());
    fireEvent.click(boton);
    expect(p.alPedirElCodigo).toHaveBeenCalledTimes(1);
    expect(p.alConfirmar).toHaveBeenCalledTimes(1);
  });

  it('K13b Dado el código gastado, Cuando se pide otro, Entonces vuelve el campo vacío y sin el aviso', async () => {
    vi.useFakeTimers();
    const p = props({
      alConfirmar: vi
        .fn()
        .mockResolvedValue({ clave: null, codigoGastado: true }),
    });
    render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();
    fireEvent.change(campo(), { target: { value: '123456' } });
    await act(async () => {
      fireEvent.click(continuar());
    });
    expect(screen.getByRole('alert')).toHaveTextContent(`${C}.codeSpent`);

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    await act(async () => {
      fireEvent.click(enviarCodigo());
    });

    expect(p.alPedirElCodigo).toHaveBeenCalledTimes(2);
    expect(campo()).toHaveValue('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    [20_000, true, `${C}.resendCodeIn:40`],
    [90_000, false, `${C}.resendCode`],
  ])(
    'K14-K15 Dado un código pedido hace %i ms, Cuando se abre, Entonces va a su campo',
    (hace, bloqueado, texto) => {
      const p = props({ codigoPedidoHaceMs: hace });
      render(<ContrasenaParaGoogleModal {...p} />);

      expect(campo()).toBeInTheDocument();
      expect(reenviar()).toHaveTextContent(texto);
      if (bloqueado) expect(reenviar()).toBeDisabled();
      else expect(reenviar()).toBeEnabled();
      expect(p.alPedirElCodigo).not.toHaveBeenCalled();
    },
  );

  it('K14b Dado un código pedido, Cuando se reabre la ventana, Entonces vuelve a su campo', () => {
    const p = props({ codigoPedidoHaceMs: null });
    const { rerender } = render(
      <ContrasenaParaGoogleModal {...p} isOpen={false} />,
    );

    rerender(<ContrasenaParaGoogleModal {...p} codigoPedidoHaceMs={5_000} />);

    expect(campo()).toBeInTheDocument();
  });

  it('K16 Dado el código, Cuando la comprobación lanza, Entonces dice que no se ha podido comprobar el código', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const p = props({ alConfirmar: vi.fn().mockRejectedValue(new Error('x')) });
    render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();
    fireEvent.change(campo(), { target: { value: '123456' } });

    await act(async () => {
      fireEvent.click(continuar());
    });

    expect(screen.getByRole('alert')).toHaveTextContent(`${C}.codeCheckFailed`);
  });

  it.each(['123 456', '123-456'])(
    'K17 Dado que se pega %s, Cuando llega al campo, Entonces quedan los 6 números',
    async (pegado) => {
      render(<ContrasenaParaGoogleModal {...props()} />);
      await pideYEspera();

      expect(campo()).not.toHaveAttribute('maxlength');
      fireEvent.change(campo(), { target: { value: pegado } });

      expect(campo()).toHaveValue('123456');
    },
  );

  it('K18 Dada la ventana abierta con el código, Cuando pasa a la contraseña, Entonces el foco va a su campo', async () => {
    const p = props();
    const { rerender } = render(<ContrasenaParaGoogleModal {...p} />);

    rerender(<ContrasenaParaGoogleModal {...p} conCodigo={false} />);

    await waitFor(() =>
      expect(screen.getByLabelText(`${C}.currentPassword`)).toHaveFocus(),
    );
  });

  it('K18b Dada la ventana con la contraseña, Cuando pasa al código, Entonces el foco va a «Enviar código»', async () => {
    const p = props({ conCodigo: false });
    const { rerender } = render(<ContrasenaParaGoogleModal {...p} />);

    rerender(<ContrasenaParaGoogleModal {...p} conCodigo />);

    await waitFor(() => expect(enviarCodigo()).toHaveFocus());
  });

  it('K19 Dado el código gastado por la marca caducada, Cuando vuelve, Entonces no repite «ya se ha usado»', async () => {
    const p = props({
      alConfirmar: vi.fn().mockResolvedValue({
        clave: `${C}.reauthExpiredCode`,
        codigoGastado: true,
      }),
    });
    render(<ContrasenaParaGoogleModal {...p} />);
    await pideYEspera();
    fireEvent.change(campo(), { target: { value: '123456' } });

    await act(async () => {
      fireEvent.click(continuar());
    });

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent(`${C}.reauthExpiredCode`);
    expect(alerta).not.toHaveTextContent(`${C}.codeSpent`);
  });

  it('K20 Dado que ya está confirmado, Cuando continúa, Entonces no pide código y manda texto vacío', async () => {
    const p = props({
      yaConfirmado: true,
      alConfirmar: vi.fn().mockResolvedValueOnce('auth:apple.linkError'),
    });
    render(<ContrasenaParaGoogleModal {...p} />);

    expect(screen.getByTestId('ya-confirmado')).toHaveTextContent(
      `${C}.codeAlreadyConfirmed`,
    );
    expect(screen.queryByLabelText(`${C}.codeLabel`)).toBeNull();
    expect(screen.queryByRole('button', { name: `${C}.sendCode` })).toBeNull();
    await waitFor(() => expect(continuar()).toHaveFocus());

    await act(async () => {
      fireEvent.click(continuar());
    });
    expect(p.alConfirmar).toHaveBeenLastCalledWith('');
    // Un fallo que no gastó la marca: se reintenta igual
    expect(screen.getByRole('alert')).toHaveTextContent('auth:apple.linkError');
    expect(continuar()).toBeEnabled();
    await act(async () => {
      fireEvent.click(continuar());
    });
    expect(p.alConfirmar).toHaveBeenCalledTimes(2);
  });

  it('K20b Dado que ya está confirmado, Cuando la marca ya no vale, Entonces pasa a «Enviar código»', async () => {
    const p = props({
      yaConfirmado: true,
      alConfirmar: vi.fn().mockResolvedValue({
        clave: `${C}.reauthExpiredCode`,
        codigoGastado: true,
      }),
    });
    render(<ContrasenaParaGoogleModal {...p} />);

    await act(async () => {
      fireEvent.click(continuar());
    });

    expect(screen.queryByTestId('ya-confirmado')).toBeNull();
    expect(enviarCodigo()).toBeInTheDocument();
  });

  it('K20c Con la contraseña, yaConfirmado no cambia nada', () => {
    render(
      <ContrasenaParaGoogleModal
        {...props({ conCodigo: false, yaConfirmado: true })}
      />,
    );

    expect(screen.queryByTestId('ya-confirmado')).toBeNull();
    expect(screen.getByLabelText(`${C}.currentPassword`)).toBeInTheDocument();
  });

  it('K21 Dado el código pedido, Cuando pasan 60 s sin intervalos (segundo plano) y la página vuelve a verse, Entonces se puede reenviar', async () => {
    vi.useFakeTimers();
    render(<ContrasenaParaGoogleModal {...props()} />);
    await pideYEspera();
    expect(reenviar()).toBeDisabled();

    // El navegador frena los intervalos en segundo plano: solo cambia la hora
    vi.setSystemTime(Date.now() + 61_000);
    await act(async () => {
      document.dispatchEvent(new globalThis.Event('visibilitychange'));
    });

    expect(reenviar()).toBeEnabled();
    expect(reenviar()).toHaveTextContent(`${C}.resendCode`);
  });

  it('K21b Dado el código pedido, Cuando un tick llega tarde, Entonces cuenta con la hora y no con los ticks', async () => {
    vi.useFakeTimers();
    render(<ContrasenaParaGoogleModal {...props()} />);
    await pideYEspera();

    vi.setSystemTime(Date.now() + 30_000);
    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });

    // 31 s pasados de verdad: quedan 29, no 59
    expect(reenviar()).toHaveTextContent(`${C}.resendCodeIn:29`);
  });

  it('K21c Dado un código pedido hace 20 s, Cuando se reabre y pasa un segundo, Entonces la espera sigue con su hora (39 s)', async () => {
    vi.useFakeTimers();
    const p = props({ codigoPedidoHaceMs: 20_000 });
    const { rerender } = render(
      <ContrasenaParaGoogleModal {...p} isOpen={false} />,
    );
    rerender(<ContrasenaParaGoogleModal {...p} />);
    expect(reenviar()).toHaveTextContent(`${C}.resendCodeIn:40`);

    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });

    expect(reenviar()).toHaveTextContent(`${C}.resendCodeIn:39`);
  });
});
