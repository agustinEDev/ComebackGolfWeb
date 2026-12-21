import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  anotaLaCuentaDeEstaPestana,
  estadoParaElLogin,
  guardaLaVueltaTrasEntrar,
  olvidaLaCuentaDeEstaPestana,
  redirigeAlLogin,
  vueltaTrasEntrar,
} from './vueltaTrasEntrar';

/**
 * La vuelta tras entrar desde lo compartido por WhatsApp (`/c/<ref>`, ADR-069),
 * igual que desde un enlace de invitación (W7): con el mismo mecanismo (la página en
 * `sessionStorage`, lo que dura la pestaña) y sin atarla a la cuenta de antes.
 *
 *   #   | qué pasa                                         | a dónde
 *   ----|--------------------------------------------------|-------------------------
 *   V1  | una redirección dura desde /c/<ref>              | se guarda y se vuelve allí
 *   V2  | ir a entrar desde /c/<ref> con una cuenta anotada| no se ata: entra otra y
 *       |                                                  | vuelve a lo compartido
 *   V3  | lo mismo por una redirección dura                | igual
 */
const REF = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';

const en = (pathname) =>
  vi.stubGlobal('location', {
    ...globalThis.location,
    pathname,
    search: '',
    hash: '',
    origin: 'http://localhost:3000',
    href: '',
  });

describe('la vuelta tras entrar desde lo compartido', () => {
  beforeEach(() => {
    sessionStorage.clear();
    olvidaLaCuentaDeEstaPestana();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('V1: se guarda y se vuelve a lo compartido', () => {
    en(`/c/${REF}`);
    guardaLaVueltaTrasEntrar();
    en('/login');
    expect(vueltaTrasEntrar(undefined)).toBe(`/c/${REF}`);
  });

  it('V2: la vuelta no se ata a la cuenta de antes', () => {
    anotaLaCuentaDeEstaPestana('u-antes');
    const estado = estadoParaElLogin({
      pathname: `/c/${REF}`,
      search: '',
      hash: '',
    });
    expect(estado.from.cuenta).toBeNull();
    en('/login');
    expect(vueltaTrasEntrar(estado.from, { cuenta: 'u-otra' })).toBe(
      `/c/${REF}`,
    );
  });

  it('V3: tampoco por una redirección dura', () => {
    en(`/c/${REF}`);
    redirigeAlLogin({ cuenta: 'u-antes' });
    en('/login');
    expect(vueltaTrasEntrar(undefined, { cuenta: 'u-otra' })).toBe(`/c/${REF}`);
  });
});
