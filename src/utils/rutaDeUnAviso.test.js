import { describe, it, expect } from 'vitest';
import { rutaInternaDelAviso } from './rutaDeUnAviso';

describe('rutaInternaDelAviso (caso 10 de la tabla)', () => {
  it.each([
    ['/feed'],
    ['/player/invitations'],
    ['/friends'],
    ['/player/matches/8f0c/scoring'],
    ['/quick-matches/41aa/scoring'],
    ['/competitions/8f0c/schedule'],
    ['/competitions/8f0c'],
    ['/competitions/8f0c?tab=1#arriba'],
  ])('las de esta web pasan: %s', (ruta) => {
    expect(rutaInternaDelAviso(ruta)).toBe(ruta);
  });

  it.each([
    ['https://evil.example/feed'],
    ['//evil.example/feed'],
    // Leída como dirección sería del mismo origen de prueba: solo la regla de
    // las dos barras la para
    ['//aviso.invalid/feed'],
    ['/\\evil.example'],
    ['\\\\evil.example'],
    ['javascript:alert(1)'],
    ['feed'],
    [' /feed'],
    ['/feed\n'],
    ['/no-existe'],
    ['/competitions/a/b/c/d'],
    [''],
    [null],
    [undefined],
    [42],
    [{ toString: () => '/feed' }],
    ['/' + 'a'.repeat(600)],
  ])('lo demás se ignora: %s', (ruta) => {
    expect(rutaInternaDelAviso(ruta)).toBeNull();
  });

  it.each([
    ['/auth/google/callback?code=x'],
    ['/reset-password/abc'],
    ['/verify-email?token=x'],
    ['/confirm-email-change?token=x'],
    ['/delete-account'],
  ])('ni las de entrar o de un solo uso: %s', (ruta) => {
    expect(rutaInternaDelAviso(ruta)).toBeNull();
  });

  // Hallazgo 3 de la revisión (5 dic 2026): el router no distingue mayúsculas
  // y decodifica los %xx, así que la lista de lo prohibido tampoco
  it.each([
    ['/AUTH/google/callback?code=x'],
    ['/Reset-Password/abc'],
    ['/%61uth/google/callback'],
    ['/%41UTH/apple/callback'],
    ['/verify%2Demail?token=x'],
    ['/feed/../auth/google/callback'],
    ['/%E0%A4%A'],
  ])('ni escritas de otra forma: %s', (ruta) => {
    expect(rutaInternaDelAviso(ruta)).toBeNull();
  });

  it.each([
    ['/feed/../friends', '/friends'],
    ['/competitions/a%20b', '/competitions/a%20b'],
    ['/competitions/8f0c?tab=1#arriba', '/competitions/8f0c?tab=1#arriba'],
    ['/Feed', '/Feed'],
  ])('devuelve la ruta ya normalizada: %s -> %s', (ruta, sale) => {
    expect(rutaInternaDelAviso(ruta)).toBe(sale);
  });
});
