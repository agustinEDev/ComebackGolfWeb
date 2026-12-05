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
    ['/competitions/a%20b', '/competitions/a%20b'],
    ['/competitions/8f0c?tab=1#arriba', '/competitions/8f0c?tab=1#arriba'],
    ['/Feed', '/Feed'],
  ])('devuelve la ruta ya normalizada: %s -> %s', (ruta, sale) => {
    expect(rutaInternaDelAviso(ruta)).toBe(sale);
  });

  // B2 (revisión de seguridad, 5 dic 2026): nada de barras ni puntos
  // escondidos con %xx, ni segmentos «.» o «..», ni barras invertidas
  it.each([
    ['/competitions/a%2Fb'],
    ['/competitions/a%2fb'],
    ['/competitions/a%5Cb'],
    ['/competitions/a%5cb'],
    ['/competitions/%2E%2E'],
    ['/competitions/%2e'],
    ['/feed/../friends'],
    ['/feed/./x'],
    ['/competitions/..'],
    ['/competitions/.'],
    ['/competitions//x'],
    // El router los acepta: solo la regla de las dos barras los para
    ['/feed//'],
    ['/player//invitations'],
  ])('B2: %s no se sigue', (ruta) => {
    expect(rutaInternaDelAviso(ruta)).toBeNull();
  });

  it('B2: un punto dentro de un segmento sí vale (no es «.» ni «..»)', () => {
    expect(rutaInternaDelAviso('/competitions/a.b')).toBe('/competitions/a.b');
  });

  // CodeRabbit #13: tampoco a la página de entrar, escrita como sea
  it.each([['/login'], ['/LOGIN'], ['/login?x=1'], ['/%6Cogin'], ['/%6cOGIN']])(
    'ni a entrar: %s',
    (ruta) => {
      expect(rutaInternaDelAviso(ruta)).toBeNull();
    },
  );
});
