import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * El WhatsApp del asistente por dentro (ADR-067): lo que no se ve desde la
 * pantalla. Las pantallas, en `CreateQuickMatchModal.whatsapp.test.jsx`.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave) => clave,
    i18n: { language: 'es' },
  }),
}));
vi.mock('../../utils/toast', () => ({ default: { error: vi.fn() } }));
const casos = vi.hoisted(() => ({
  guarda: vi.fn(),
  prepara: vi.fn(),
  borra: vi.fn(),
  quita: vi.fn(),
  confirma: vi.fn(),
  enlace: vi.fn(),
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.enlace(...a) },
  invitarDesdeElAsistenteUseCase: {
    guardaLaPartida: (...a) => casos.guarda(...a),
    preparaUnSitio: (...a) => casos.prepara(...a),
    confirmaElSitio: (...a) => casos.confirma(...a),
    quitaElSitio: (...a) => casos.quita(...a),
    borraLaPartida: (...a) => casos.borra(...a),
  },
}));

const { useWhatsAppDelAsistente } = await import('./useWhatsAppDelAsistente');

const monta = () =>
  renderHook(() =>
    useWhatsAppDelAsistente({
      ajustesDeLaPartida: () => ({ golfCourseId: 'c1' }),
      campo: 'Abama',
    }),
  );

describe('useWhatsAppDelAsistente', () => {
  let abre;
  beforeEach(() => {
    vi.clearAllMocks();
    for (const f of ['guarda', 'prepara', 'borra', 'quita', 'confirma'])
      casos[f].mockResolvedValue(undefined);
    casos.enlace.mockResolvedValue({ url: 'https://x/i/t' });
    abre = vi.spyOn(globalThis, 'open').mockReturnValue(null);
  });
  afterEach(() => abre.mockRestore());

  it('con el enlace aún sin preparar, enviar no abre nada ni confirma', () => {
    casos.enlace.mockReturnValue(new Promise(() => {}));
    const { result } = monta();
    act(() => result.current.abre(false));
    let suSitio;
    act(() => {
      suSitio = result.current.envia(
        { firstName: 'Juan', teeColor: 'YELLOW' },
        vi.fn(),
      );
    });
    expect(suSitio).toBeNull();
    expect(abre).not.toHaveBeenCalled();
    expect(casos.confirma).not.toHaveBeenCalled();
  });

  it('con invitados se reutiliza la guardada; sin ellos, se borra y se guarda otra', async () => {
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    const primera = casos.guarda.mock.calls[0][0].quickMatchId;
    act(() => {
      result.current.envia({ firstName: 'Juan', teeColor: 'YELLOW' }, vi.fn());
    });
    // Con un invitado ya enviado: la misma
    act(() => result.current.abre(true));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(casos.guarda).toHaveBeenCalledTimes(1);
    act(() => result.current.cierra());
    // Sin invitados (se quitó): otra, y la de antes se borra
    act(() => result.current.abre(false));
    await waitFor(() => expect(casos.guarda).toHaveBeenCalledTimes(2));
    expect(casos.guarda.mock.calls[1][0].quickMatchId).not.toBe(primera);
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(primera));
  });
});
