import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  aplazaLaTarjeta,
  laTarjetaEstaAplazada,
  apuntaLaEleccion,
  eleccionDeAvisos,
  DIAS_DE_AHORA_NO,
  olvidaLosAvisosDeLaCuenta,
  avisosEncendidosPara,
  olvidaLaMemoriaDeLasElecciones,
  DIAS_TRAS_UNA_PREGUNTA_SIN_RESPUESTA,
  aplazaTrasUnaPreguntaSinRespuesta,
  laPreguntaSinRespuestaEstaAplazada,
} from './preferenciaDeAvisos';
import { huellaDeLaCuenta } from './aplazamientoPorCuenta';

const DIA = 24 * 60 * 60 * 1000;
const AHORA = Date.UTC(2026, 11, 5, 12);

const almacen = () => {
  const datos = new Map();
  return {
    getItem: vi.fn((k) => (datos.has(k) ? datos.get(k) : null)),
    setItem: vi.fn((k, v) => datos.set(k, String(v))),
    removeItem: vi.fn((k) => datos.delete(k)),
  };
};

describe('«Ahora no» de la tarjeta de los avisos (caso 5), por cuenta', () => {
  beforeEach(() => vi.stubGlobal('localStorage', almacen()));
  afterEach(() => vi.unstubAllGlobals());

  it('son 30 días', () => {
    expect(DIAS_DE_AHORA_NO).toBe(30);
  });

  it('aplazada justo hasta los 30 días, para esa cuenta', () => {
    expect(laTarjetaEstaAplazada('u-1', AHORA)).toBe(false);
    aplazaLaTarjeta('u-1', AHORA);
    expect(laTarjetaEstaAplazada('u-1', AHORA + 30 * DIA - 1)).toBe(true);
    expect(laTarjetaEstaAplazada('u-1', AHORA + 30 * DIA)).toBe(false);
    expect(laTarjetaEstaAplazada('u-2', AHORA)).toBe(false);
    expect(
      globalThis.localStorage.getItem(
        `comebackgolf-avisos-ahora-no:${huellaDeLaCuenta('u-1')}`,
      ),
    ).toBe(String(AHORA));
  });
});

describe('la elección de cada cuenta en este móvil (A, 5 dic 2026)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', almacen());
    olvidaLaMemoriaDeLasElecciones();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sin elección, null', () => {
    expect(eleccionDeAvisos('u-1')).toBeNull();
  });

  it('activados o apagados, con la cuenta en la clave', () => {
    apuntaLaEleccion('u-1', 'activados');
    expect(eleccionDeAvisos('u-1')).toBe('activados');
    expect(
      globalThis.localStorage.getItem(
        `comebackgolf-avisos:${huellaDeLaCuenta('u-1')}`,
      ),
    ).toBe('activados');
    apuntaLaEleccion('u-1', 'apagados');
    expect(eleccionDeAvisos('u-1')).toBe('apagados');
  });

  it('otra cuenta del mismo móvil tiene lo suyo', () => {
    apuntaLaEleccion('u-1', 'apagados');
    expect(eleccionDeAvisos('u-2')).toBeNull();
  });

  it('sin cuenta, o con un valor que no es una elección, no se guarda', () => {
    apuntaLaEleccion(null, 'activados');
    apuntaLaEleccion('', 'activados');
    apuntaLaEleccion('u-1', 'quizas');
    expect(globalThis.localStorage.setItem).not.toHaveBeenCalled();
    expect(eleccionDeAvisos(null)).toBeNull();
  });

  it('lo guardado que no es una elección se lee como ninguna', () => {
    olvidaLaMemoriaDeLasElecciones();
    globalThis.localStorage.setItem(
      `comebackgolf-avisos:${huellaDeLaCuenta('u-1')}`,
      'x',
    );
    expect(eleccionDeAvisos('u-1')).toBeNull();
  });

  it('#7: sin almacenamiento no revienta y lo elegido vale en esta carga', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => {
        throw new Error('x');
      },
    });
    expect(() => apuntaLaEleccion('u-1', 'apagados')).not.toThrow();
    expect(eleccionDeAvisos('u-1')).toBe('apagados');
    expect(eleccionDeAvisos('u-2')).toBeNull();
    // Y eliminar la cuenta lo olvida también de la memoria
    olvidaLosAvisosDeLaCuenta('u-1');
    expect(eleccionDeAvisos('u-1')).toBeNull();
  });

  it('encendidos por defecto: todo menos «apagados»', () => {
    expect(avisosEncendidosPara('u-1')).toBe(true);
    apuntaLaEleccion('u-1', 'apagados');
    expect(avisosEncendidosPara('u-1')).toBe(false);
    apuntaLaEleccion('u-1', 'activados');
    expect(avisosEncendidosPara('u-1')).toBe(true);
    expect(avisosEncendidosPara(null)).toBe(false);
  });

  it('B5: al eliminar la cuenta se borra lo suyo (elección y «Ahora no»), no lo de otra', () => {
    apuntaLaEleccion('u-1', 'apagados');
    aplazaLaTarjeta('u-1', AHORA);
    apuntaLaEleccion('u-2', 'activados');
    olvidaLosAvisosDeLaCuenta('u-1');
    expect(eleccionDeAvisos('u-1')).toBeNull();
    expect(laTarjetaEstaAplazada('u-1', AHORA)).toBe(false);
    expect(eleccionDeAvisos('u-2')).toBe('activados');
  });
});

// Segunda revisión (8 dic 2026): «Continuar» sin respuesta del sistema (el
// plugin falla, o en Android 13+ se cierra la pregunta) aplaza la pantalla al
// abrir 7 días, aparte de los 30 del «Ahora no»
describe('la pregunta sin respuesta: 7 días', () => {
  beforeEach(() => vi.stubGlobal('localStorage', almacen()));
  afterEach(() => vi.unstubAllGlobals());

  it('aplaza 7 días a esa cuenta, con su clave con huella', () => {
    expect(DIAS_TRAS_UNA_PREGUNTA_SIN_RESPUESTA).toBe(7);
    aplazaTrasUnaPreguntaSinRespuesta('u-1', AHORA);
    expect(
      globalThis.localStorage.getItem(
        `comebackgolf-avisos-sin-respuesta:${huellaDeLaCuenta('u-1')}`,
      ),
    ).toBe(String(AHORA));
    expect(laPreguntaSinRespuestaEstaAplazada('u-1', AHORA + 7 * DIA - 1)).toBe(
      true,
    );
    expect(laPreguntaSinRespuestaEstaAplazada('u-1', AHORA + 7 * DIA)).toBe(
      false,
    );
    expect(laPreguntaSinRespuestaEstaAplazada('u-2', AHORA + 1)).toBe(false);
  });

  it('no es el «Ahora no» de 30 días', () => {
    aplazaTrasUnaPreguntaSinRespuesta('u-1', AHORA);
    expect(laTarjetaEstaAplazada('u-1', AHORA + 1)).toBe(false);
  });

  it('se borra al eliminar la cuenta', () => {
    aplazaTrasUnaPreguntaSinRespuesta('u-1', AHORA);
    olvidaLosAvisosDeLaCuenta('u-1');
    expect(laPreguntaSinRespuestaEstaAplazada('u-1', AHORA + 1)).toBe(false);
  });
});

// CodeRabbit: sin almacenamiento, el «Ahora no» vale igual en esta carga (como
// la elección), para la tarjeta y la pantalla al abrir
describe('«Ahora no» sin almacenamiento', () => {
  beforeEach(() => {
    olvidaLaMemoriaDeLasElecciones();
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    });
  });
  afterEach(() => {
    olvidaLaMemoriaDeLasElecciones();
    vi.unstubAllGlobals();
  });

  it('se recuerda en esta carga, solo para esa cuenta', () => {
    aplazaLaTarjeta('u-1', AHORA);
    expect(laTarjetaEstaAplazada('u-1', AHORA + 1)).toBe(true);
    expect(laTarjetaEstaAplazada('u-1', AHORA + 30 * DIA)).toBe(false);
    expect(laTarjetaEstaAplazada('u-2', AHORA + 1)).toBe(false);
  });

  it('se olvida al eliminar la cuenta', () => {
    aplazaLaTarjeta('u-1', AHORA);
    olvidaLosAvisosDeLaCuenta('u-1');
    expect(laTarjetaEstaAplazada('u-1', AHORA + 1)).toBe(false);
  });
});
