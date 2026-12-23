import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FichasFederativas from './FichasFederativas';
import customToast from '../../utils/toast';

/**
 * «¿Eres tú?» (23 dic 2026). Nombre y licencias inventados.
 *
 *   caso                                   | qué pasa
 *   ---------------------------------------|---------------------------------------------
 *   L1 hay fichas compatibles              | nombre, licencia, hándicap, club y federación
 *   L2 elige una                           | se confirma por su licencia y se avisa a quien la enseña
 *   L3 mientras se confirma                | ningún «Soy yo» se puede pulsar otra vez
 *   L4 ninguna compatible                  | lo dice, con «Revisar mi nombre» si hay a dónde ir
 *   L5 la RFEG no responde (503)           | lo dice, con «Reintentar», que vuelve a pedir
 *   L6 demasiados intentos (429)           | lo dice, sin «Reintentar»
 *   L7 otro fallo                          | texto general, con «Reintentar»
 *   L8 la ficha ya no vale (400)           | lo dice y la lista se vuelve a cargar
 *   L9 confirmar falla (429, 503, otro)    | cada uno su texto; la lista sigue
 *   L10 se desmonta con la petición en vuelo | no escribe nada
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, valores) =>
      valores ? `${clave} ${Object.values(valores).join(' ')}` : clave,
    i18n: { language: 'es' },
  }),
}));
const mockRegistra = vi.fn();
vi.mock('../../utils/registraElFallo', () => ({
  registraElFallo: (...a) => mockRegistra(...a),
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

const mockLista = vi.fn();
const mockConfirma = vi.fn();
const mockCorrige = vi.fn();
vi.mock('../../services/sesionCompartida', () => ({
  corrigeLaFichaEnLaSesion: (...a) => mockCorrige(...a),
}));
vi.mock('../../composition', () => ({
  listRfegCandidatesUseCase: { execute: (...a) => mockLista(...a) },
  confirmRfegRecordUseCase: { execute: (...a) => mockConfirma(...a) },
}));

const CONFIRMADO = { id: 'u-1', rfegLicence: 'GC01234567' };
const SUYA = {
  licence: 'GC01234567',
  fullName: 'LUCAS MATEO PRADO TORRES CALVO',
  club: 'CLUB DE PRUEBA',
  federation: 'CANARIAS',
  handicap: 14.2,
};
const OTRA = {
  licence: 'CM07654321',
  fullName: 'LUCAS PRADO TORRES CALVO',
  club: null,
  federation: null,
  handicap: null,
};
const fallo = (status) => Object.assign(new Error('x'), { status });

describe('FichasFederativas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLista.mockResolvedValue([SUYA, OTRA]);
    mockConfirma.mockResolvedValue(CONFIRMADO);
  });

  it('L1: enseña cada ficha con su nombre, licencia, hándicap, club y federación', async () => {
    render(<FichasFederativas onConfirmada={() => {}} />);

    expect(screen.getByRole('status')).toHaveTextContent('rfegRecord.loading');
    const suya = await screen.findByTestId('ficha-0');
    expect(suya).toHaveTextContent('LUCAS MATEO PRADO TORRES CALVO');
    expect(suya).toHaveTextContent('rfegRecord.licence GC01234567');
    expect(suya).toHaveTextContent('rfegRecord.handicap 14,2');
    expect(suya).toHaveTextContent('CLUB DE PRUEBA · CANARIAS');
    const otra = screen.getByTestId('ficha-1');
    expect(otra).toHaveTextContent('rfegRecord.noHandicap');
    expect(otra).not.toHaveTextContent('·  ·');
    expect(mockLista).toHaveBeenCalledTimes(1);
  });

  it('L1b: la licencia no va en ningún atributo: los atributos llegan a la grabación de errores', async () => {
    const { container } = render(<FichasFederativas onConfirmada={() => {}} />);
    await screen.findByTestId('ficha-0');

    for (const nodo of container.querySelectorAll('*'))
      for (const atributo of nodo.attributes)
        expect(atributo.value).not.toMatch(/GC01234567|CM07654321/);
  });

  it('L2: al elegir una, se confirma por su licencia y se avisa', async () => {
    const onConfirmada = vi.fn();
    render(<FichasFederativas onConfirmada={onConfirmada} />);
    const suya = await screen.findByTestId('ficha-0');

    fireEvent.click(suya.querySelector('button'));

    await waitFor(() => expect(onConfirmada).toHaveBeenCalledTimes(1));
    expect(mockConfirma).toHaveBeenCalledWith({ licence: 'GC01234567' });
    // Lo que devolvió el servidor va a la sesión sin esperar a la relectura
    expect(mockCorrige).toHaveBeenCalledWith(CONFIRMADO);
    expect(customToast.success).toHaveBeenCalledWith(
      'rfegRecord.confirmedToast',
    );
    expect(customToast.error).not.toHaveBeenCalled();
  });

  it('L3: mientras se confirma, no se puede pulsar ningún otro', async () => {
    let suelta;
    mockConfirma.mockReturnValue(
      new Promise((resolve) => {
        suelta = resolve;
      }),
    );
    render(<FichasFederativas onConfirmada={() => {}} />);
    const suya = await screen.findByTestId('ficha-0');

    fireEvent.click(suya.querySelector('button'));

    const botones = screen.getAllByRole('button');
    expect(botones).toHaveLength(2);
    for (const boton of botones) expect(boton).toBeDisabled();
    expect(suya.querySelector('button')).toHaveTextContent(
      'rfegRecord.confirming',
    );
    fireEvent.click(botones[1]);
    expect(mockConfirma).toHaveBeenCalledTimes(1);
    suelta({});
    await waitFor(() =>
      expect(suya.querySelector('button')).not.toBeDisabled(),
    );
  });

  it('L3b: bloqueada (se está mandando «No estoy federado») no se confirma ninguna', async () => {
    render(<FichasFederativas onConfirmada={() => {}} bloqueada />);
    const suya = await screen.findByTestId('ficha-0');

    for (const boton of screen.getAllByRole('button'))
      expect(boton).toBeDisabled();
    const boton = suya.querySelector('button');
    fireEvent.click(boton);

    expect(mockConfirma).not.toHaveBeenCalled();
    // Y sigue diciendo «Soy yo»: no es que se esté confirmando
    expect(boton).toHaveTextContent('rfegRecord.itsMe');
  });

  it('L3c: avisa a quien la enseña de que hay una confirmación en curso, y de que ha acabado', async () => {
    let suelta;
    mockConfirma.mockReturnValue(
      new Promise((resolve) => {
        suelta = resolve;
      }),
    );
    const alCambiarElEnvio = vi.fn();
    render(
      <FichasFederativas
        onConfirmada={() => {}}
        alCambiarElEnvio={alCambiarElEnvio}
      />,
    );
    const suya = await screen.findByTestId('ficha-0');
    expect(alCambiarElEnvio.mock.calls).toEqual([[false]]);

    fireEvent.click(suya.querySelector('button'));
    await waitFor(() =>
      expect(alCambiarElEnvio).toHaveBeenLastCalledWith(true),
    );

    suelta({});
    await waitFor(() =>
      expect(alCambiarElEnvio).toHaveBeenLastCalledWith(false),
    );
    expect(alCambiarElEnvio).toHaveBeenCalledTimes(3);
  });

  it('L4: sin ninguna compatible lo dice, y ofrece revisar el nombre si hay a dónde', async () => {
    mockLista.mockResolvedValue([]);
    const alRevisar = vi.fn();
    const { unmount } = render(
      <FichasFederativas
        onConfirmada={() => {}}
        alRevisarElNombre={alRevisar}
      />,
    );

    expect(await screen.findByText('rfegRecord.empty')).toBeInTheDocument();
    expect(screen.getByText('rfegRecord.emptyHelp')).toBeInTheDocument();
    fireEvent.click(screen.getByText('rfegRecord.reviewName'));
    expect(alRevisar).toHaveBeenCalledTimes(1);
    unmount();

    render(<FichasFederativas onConfirmada={() => {}} />);
    expect(await screen.findByText('rfegRecord.empty')).toBeInTheDocument();
    expect(screen.queryByText('rfegRecord.reviewName')).not.toBeInTheDocument();
  });

  it.each([
    ['L5', 503, 'rfegRecord.unavailable', 'fichas-caida'],
    ['L7', 500, 'rfegRecord.loadFailed', 'fichas-fallo'],
    ['L7b', undefined, 'rfegRecord.loadFailed', 'fichas-fallo'],
  ])(
    '%s: si la lista falla (%s) lo dice y «Reintentar» vuelve a pedirla',
    async (_caso, status, texto, testId) => {
      mockLista.mockRejectedValueOnce(fallo(status));
      render(<FichasFederativas onConfirmada={() => {}} />);

      expect(await screen.findByTestId(testId)).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(texto);
      // La RFEG caída es una respuesta esperada; lo demás deja rastro
      expect(mockRegistra).toHaveBeenCalledTimes(status === 503 ? 0 : 1);

      fireEvent.click(screen.getByText('rfegRecord.retry'));

      expect(await screen.findByTestId('ficha-0')).toBeInTheDocument();
      expect(mockLista).toHaveBeenCalledTimes(2);
    },
  );

  it('L6: con demasiados intentos lo dice y no ofrece reintentar', async () => {
    mockLista.mockRejectedValue(fallo(429));
    render(<FichasFederativas onConfirmada={() => {}} />);

    expect(await screen.findByTestId('fichas-limite')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'rfegRecord.rateLimited',
    );
    expect(screen.queryByText('rfegRecord.retry')).not.toBeInTheDocument();
    expect(mockRegistra).not.toHaveBeenCalled();
  });

  it('L8: si la ficha ya no vale (400) lo dice y vuelve a cargar la lista', async () => {
    mockConfirma.mockRejectedValue(fallo(400));
    mockLista.mockResolvedValueOnce([SUYA, OTRA]).mockResolvedValueOnce([OTRA]);
    const onConfirmada = vi.fn();
    render(<FichasFederativas onConfirmada={onConfirmada} />);
    const suya = await screen.findByTestId('ficha-0');

    fireEvent.click(suya.querySelector('button'));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith(
        'rfegRecord.noLongerValid',
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByText('LUCAS MATEO PRADO TORRES CALVO'),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('LUCAS PRADO TORRES CALVO')).toBeInTheDocument();
    expect(mockLista).toHaveBeenCalledTimes(2);
    expect(onConfirmada).not.toHaveBeenCalled();
    expect(customToast.success).not.toHaveBeenCalled();
  });

  it.each([
    ['L9a', 429, 'rfegRecord.rateLimited'],
    ['L9b', 503, 'rfegRecord.unavailable'],
    ['L9c', 500, 'rfegRecord.confirmFailed'],
    ['L9d', undefined, 'rfegRecord.confirmFailed'],
  ])(
    '%s: si confirmar falla (%s) dice su motivo y la lista sigue',
    async (_caso, status, texto) => {
      mockConfirma.mockRejectedValue(fallo(status));
      const onConfirmada = vi.fn();
      render(<FichasFederativas onConfirmada={onConfirmada} />);
      const suya = await screen.findByTestId('ficha-0');

      fireEvent.click(suya.querySelector('button'));

      await waitFor(() =>
        expect(customToast.error).toHaveBeenCalledWith(texto),
      );
      expect(customToast.error).toHaveBeenCalledTimes(1);
      expect(mockRegistra).toHaveBeenCalledTimes(
        status === 429 || status === 503 ? 0 : 1,
      );
      expect(mockLista).toHaveBeenCalledTimes(1);
      expect(onConfirmada).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(suya.querySelector('button')).not.toBeDisabled(),
      );
    },
  );

  it('L10: desmontada con la lista en vuelo, no escribe nada', async () => {
    let suelta;
    mockLista.mockReturnValue(
      new Promise((resolve) => {
        suelta = resolve;
      }),
    );
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = render(<FichasFederativas onConfirmada={() => {}} />);

    unmount();
    suelta([SUYA]);
    await Promise.resolve();

    expect(errores).not.toHaveBeenCalled();
    errores.mockRestore();
  });
});
