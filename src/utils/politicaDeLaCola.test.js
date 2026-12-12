import { describe, expect, it } from 'vitest';

import {
  esFalloDeTodaLaSesion,
  esRechazoDefinitivo,
  seGuardaParaDespues,
  noLlegoAlServidor,
  yaTeniaGolpe,
} from './politicaDeLaCola';

const errorCon = (status) =>
  Object.assign(new Error(`HTTP ${status}`), { status });
const errorDeRespuesta = (status) =>
  Object.assign(new Error('boom'), { response: { status } });

describe('politicaDeLaCola', () => {
  it('sin respuesta se guarda: no se ha podido preguntar', () => {
    // Sin cobertura, o el fallo de CSRF que api.js lanza como Error pelado
    expect(seGuardaParaDespues(new TypeError('Failed to fetch'))).toBe(true);
    expect(seGuardaParaDespues(new Error('CSRF'))).toBe(true);
    expect(seGuardaParaDespues(undefined)).toBe(true);
  });

  it.each([401, 408, 429])(
    'un %s se guarda: no es culpa del golpe',
    (codigo) => {
      // Abrir la aplicación días después con golpes guardados da un 401, y
      // descartar por eso sería borrar anotaciones buenas
      expect(seGuardaParaDespues(errorCon(codigo))).toBe(true);
      expect(esRechazoDefinitivo(errorCon(codigo))).toBe(false);
    },
  );

  it.each([400, 403, 404, 409, 422])(
    'un %s se descarta: la petición no entra',
    (codigo) => {
      expect(esRechazoDefinitivo(errorCon(codigo))).toBe(true);
    },
  );

  it.each([500, 502, 503])('un %s se guarda: el servidor volverá', (codigo) => {
    expect(seGuardaParaDespues(errorCon(codigo))).toBe(true);
  });

  it('lee el código esté donde esté', () => {
    // Unos errores lo traen arriba y otros dentro de `response`
    expect(esRechazoDefinitivo(errorDeRespuesta(409))).toBe(true);
    expect(seGuardaParaDespues(errorDeRespuesta(503))).toBe(true);
  });

  it('«aún no ha abierto» se guarda, aunque sea un 409: se arregla esperando', () => {
    // BE #305: el partido abre a una hora. Un golpe anotado antes —reloj del
    // móvil adelantado, o anotado sin cobertura— entrará cuando abra, así que
    // descartarlo pierde una vuelta buena
    const aunNoAbre = Object.assign(new Error('abre a las 06:00'), {
      status: 409,
      errorCode: 'SCORING_NOT_OPEN_YET',
    });
    expect(seGuardaParaDespues(aunNoAbre)).toBe(true);
    expect(esRechazoDefinitivo(aunNoAbre)).toBe(false);
  });

  it('y lo lee también cuando el código viene dentro de la respuesta', () => {
    const aunNoAbre = Object.assign(new Error('abre a las 06:00'), {
      response: { status: 409, data: { error_code: 'SCORING_NOT_OPEN_YET' } },
    });
    expect(seGuardaParaDespues(aunNoAbre)).toBe(true);
  });

  it('y NO para el vaciado: es de esa anotación, no de la sesión', () => {
    // El partido de la tarde aún no abre; el de la mañana sí. Tomarlo por un
    // fallo de sesión dejaba sin enviar los golpes de la mañana que van detrás
    const aunNoAbre = Object.assign(new Error('abre a las 18:00'), {
      status: 409,
      errorCode: 'SCORING_NOT_OPEN_YET',
    });
    expect(esFalloDeTodaLaSesion(aunNoAbre)).toBe(false);
  });

  it('otro 409 con código propio sigue siendo definitivo', () => {
    const otro = Object.assign(new Error('tarjeta entregada'), {
      status: 409,
      errorCode: 'SCORECARD_ALREADY_SUBMITTED',
    });
    expect(esRechazoDefinitivo(otro)).toBe(true);
  });

  it('las dos preguntas son exactamente contrarias', () => {
    for (const codigo of [
      undefined,
      400,
      401,
      403,
      408,
      409,
      422,
      429,
      500,
      503,
    ]) {
      const err =
        codigo === undefined ? new Error('sin código') : errorCon(codigo);
      expect(esRechazoDefinitivo(err)).toBe(!seGuardaParaDespues(err));
    }
  });
});

describe('noLlegoAlServidor · la petición abortada (FE #551)', () => {
  it('una petición abortada cuenta como que no llegó', () => {
    // Es lo que lanza el refresco del token al vencer su tope de 15 s. Sin
    // esto no era rechazo, ni sesión, ni red: el bucle seguía con la
    // siguiente y doce golpes eran tres minutos de peticiones condenadas
    const abortada = new Error('The operation was aborted.');
    abortada.name = 'AbortError';

    expect(noLlegoAlServidor(abortada)).toBe(true);
    expect(esRechazoDefinitivo(abortada)).toBe(false);
  });

  it('y una que vence por tiempo, igual', () => {
    const vencida = new Error('The operation timed out.');
    vencida.name = 'TimeoutError';

    expect(noLlegoAlServidor(vencida)).toBe(true);
  });

  it('pero un error de validación del caso de uso NO', () => {
    // Ese habla solo de esa anotación: parar por él dejaría las demás sin
    // enviar en cada reconexión, para siempre
    expect(noLlegoAlServidor(new Error('Marked player ID is required'))).toBe(
      false,
    );
  });
});

// F4: el 403 de Términos sin aceptar no es culpa del golpe, sino de la sesión.
// Descartarlo como un 403 cualquiera borraba anotaciones buenas
describe('politicaDeLaCola · Términos sin aceptar', () => {
  const terminos = Object.assign(new Error('Terms not accepted'), {
    status: 403,
    errorCode: 'TERMS_NOT_ACCEPTED',
  });

  it('se guarda para después, no se descarta', () => {
    expect(seGuardaParaDespues(terminos)).toBe(true);
    expect(esRechazoDefinitivo(terminos)).toBe(false);
  });

  it('para el vaciado: es de toda la sesión', () => {
    expect(esFalloDeTodaLaSesion(terminos)).toBe(true);
  });

  it('un 403 cualquiera se sigue descartando', () => {
    expect(esRechazoDefinitivo(errorCon(403))).toBe(true);
  });
});

// F7 (25 oct 2026): el retirado del fourball no anota hasta que se deshaga; su
// golpe en la cola no se salva reintentándolo (BE #665)
describe('politicaDeLaCola · jugador retirado', () => {
  it('F7: un 409 PLAYER_WITHDRAWN es definitivo', () => {
    const rechazo = Object.assign(new Error('retirado'), {
      status: 409,
      errorCode: 'PLAYER_WITHDRAWN',
    });
    expect(esRechazoDefinitivo(rechazo)).toBe(true);
    expect(seGuardaParaDespues(rechazo)).toBe(false);
  });
});

describe('politicaDeLaCola · el hoyo ya tenía golpe (API #164)', () => {
  const conCodigo = (status, errorCode) =>
    Object.assign(new Error(`HTTP ${status}`), { status, errorCode });

  it('el 409 HOLE_ALREADY_SCORED es que el hoyo ya está anotado', () => {
    expect(yaTeniaGolpe(conCodigo(409, 'HOLE_ALREADY_SCORED'))).toBe(true);
  });

  it('también con el código dentro de la respuesta', () => {
    const error = Object.assign(new Error('boom'), {
      response: { status: 409, data: { error_code: 'HOLE_ALREADY_SCORED' } },
    });
    expect(yaTeniaGolpe(error)).toBe(true);
  });

  it.each([
    ['otro 409', conCodigo(409, 'QUICK_MATCH_NOT_IN_PROGRESS')],
    ['un 409 sin código', conCodigo(409)],
    ['el código con otro estado', conCodigo(400, 'HOLE_ALREADY_SCORED')],
    ['sin cobertura', new TypeError('Failed to fetch')],
    ['nada', undefined],
  ])('%s no lo es', (_caso, error) => {
    expect(yaTeniaGolpe(error)).toBe(false);
  });
});
