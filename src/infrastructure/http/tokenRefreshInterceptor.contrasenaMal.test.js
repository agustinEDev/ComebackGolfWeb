/**
 * Un 401 por la contraseña actual mal escrita no se refresca ni se repite
 * (BE #753). Cada petición a Seguridad y a la reautenticación cuenta en un
 * límite por usuario: repetirla gastaba dos intentos por error, y con dos erratas
 * el cambio de correo quedaba bloqueado una hora.
 *
 *   #   ruta                         | 401                       | resultado
 *   ----|-------------------------------|---------------------------|---------------------------
 *   W1  PATCH /users/security        | contraseña mal            | se devuelve, sin refrescar
 *   W2  POST /auth/reauthenticate    | contraseña mal            | se devuelve, sin refrescar
 *   W3  PATCH /users/security        | token caducado            | se refresca y se repite
 *   W4  otra ruta                    | cualquier 401             | se refresca, como siempre
 *   W6  POST /users/me/delete        | contraseña mal            | se devuelve, sin refrescar
 *       (eliminar la cuenta, 1 dic 2026)
 *   W7  POST /users/me/delete        | token caducado            | se refresca y se repite
 *   W8  POST /users/me/deletion-code | cualquier 401             | se refresca: la ruta se compara entera
 *   W9  la de eliminar, con origen y consulta | contraseña mal | se devuelve, sin refrescar
 *   W10 POST /users/me/delete/x      | cualquier 401             | se refresca: no es la de eliminar
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
// Como en la app: la respuesta de la interfaz al transporte, registrada antes de nada
import '../../composition/interfazDelTransporte';

vi.mock('./deviceRevocationLogout', async (original) => ({
  ...(await original()),
  handleSessionExpiredLogout: vi.fn(),
  handleDeviceRevocationLogout: vi.fn(),
}));

const respuesta = (status, cuerpo = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: '',
  url: '',
  headers: new globalThis.Headers({ 'content-type': 'application/json' }),
  json: async () => cuerpo,
  clone() {
    return respuesta(status, cuerpo);
  },
});
const CONTRASENA_MAL = { detail: 'Current password is incorrect' };
const TOKEN_CADUCADO = { detail: 'Token inválido o expirado' };

const esRefresco = (url) => String(url).includes('/auth/refresh-token');

describe('el interceptor no repite un 401 por contraseña mal escrita', () => {
  let fetchWithTokenRefresh;

  beforeEach(async () => {
    vi.resetModules();
    await import('../../composition/interfazDelTransporte');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ({ fetchWithTokenRefresh } = await import('./tokenRefreshInterceptor'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const con = (primera) => {
    let llamadas = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (esRefresco(url)) return respuesta(200, { csrf_token: 'N' });
        llamadas += 1;
        return llamadas === 1
          ? respuesta(401, primera)
          : respuesta(200, { ok: true });
      }),
    );
  };
  const refrescos = () =>
    globalThis.fetch.mock.calls.filter(([u]) => esRefresco(u)).length;
  const peticiones = () =>
    globalThis.fetch.mock.calls.filter(([u]) => !esRefresco(u)).length;

  it.each([
    ['W1', '/api/v1/users/security', 'PATCH'],
    ['W2', '/api/v1/auth/reauthenticate', 'POST'],
    ['W6', '/api/v1/users/me/delete', 'POST'],
  ])(
    '%s: %s con la contraseña mal se devuelve tal cual',
    async (_caso, ruta, metodo) => {
      con(CONTRASENA_MAL);

      const r = await fetchWithTokenRefresh(ruta, {
        method: metodo,
        headers: {},
      });

      expect(r.status).toBe(401);
      expect(refrescos()).toBe(0);
      expect(peticiones()).toBe(1);
    },
  );

  it('W3: con el token caducado, Seguridad sí se refresca y se repite', async () => {
    con(TOKEN_CADUCADO);

    const r = await fetchWithTokenRefresh('/api/v1/users/security', {
      method: 'PATCH',
      headers: {},
    });

    expect(r.status).toBe(200);
    expect(refrescos()).toBe(1);
    expect(peticiones()).toBe(2);
  });

  it('W5: «falta el dispositivo» es de token: se refresca (BE #737, el refresco trae did)', async () => {
    con({ detail: 'Token inválido: falta el dispositivo' });

    const r = await fetchWithTokenRefresh('/api/v1/auth/reauthenticate', {
      method: 'POST',
      headers: {},
    });

    expect(r.status).toBe(200);
    expect(refrescos()).toBe(1);
  });

  it('W7: eliminar la cuenta con el token caducado sí se refresca y se repite', async () => {
    con(TOKEN_CADUCADO);

    const r = await fetchWithTokenRefresh('/api/v1/users/me/delete', {
      method: 'POST',
      headers: {},
    });

    expect(r.status).toBe(200);
    expect(refrescos()).toBe(1);
  });

  it.each([
    ['W8', '/api/v1/users/me/deletion-code'],
    ['W10', '/api/v1/users/me/delete/x'],
    // Con la API bajo un prefijo, la de eliminar sigue siendo ella (CodeRabbit)
    ['W11', '/gateway/api/v1/users/me/delete'],
    ['W9', 'http://localhost:8000/api/v1/users/me/delete?x=1'],
  ])('%s: la ruta se compara entera (%s)', async (caso, ruta) => {
    con(CONTRASENA_MAL);

    const r = await fetchWithTokenRefresh(ruta, {
      method: 'POST',
      headers: {},
    });

    // W8: pedir el código no lleva contraseña: un 401 es de la sesión y se
    // refresca, aunque su ruta empiece como la de eliminar (revisión).
    // W9: con origen y consulta, sigue siendo la de eliminar: no se refresca
    // W10: otra ruta que empieza como la de eliminar: un 401 suyo es de la sesión
    if (caso === 'W8' || caso === 'W10') expect(refrescos()).toBe(1);
    else {
      expect(r.status).toBe(401);
      expect(refrescos()).toBe(0);
    }
  });

  it('W4: otra ruta se refresca como siempre', async () => {
    con(CONTRASENA_MAL);

    const r = await fetchWithTokenRefresh('/api/v1/users/me', {
      method: 'GET',
      headers: {},
    });

    expect(r.status).toBe(200);
    expect(refrescos()).toBe(1);
  });
});
