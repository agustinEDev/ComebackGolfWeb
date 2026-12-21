import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * El refresco del hándicap al ENTRAR por cualquier camino y al ABRIR la app con
 * la sesión ya abierta (21 dic 2026). Solo lo lanzaba el login con correo y
 * contraseña: quien entra con Google o Apple, o abre la app con la sesión
 * renovada sola, se quedaba semanas con el hándicap de otro día.
 *
 * Al abrir, como mucho una vez al día por dispositivo: el servidor ya protege
 * «una vez al día», pero sin el apunte saldría una petición en cada arranque.
 * Casos: refresco-hcp/CASOS.md (A1–A16, E1–E2).
 */

const refresco = vi.fn();
vi.mock('../composition', () => ({
  refreshOwnHandicapUseCase: { execute: (...args) => refresco(...args) },
}));

const consulta = vi.fn();
vi.mock('./sesionCompartida', () => ({
  consultaLaSesion: (...args) => consulta(...args),
}));

const guardado = {};
vi.stubGlobal('localStorage', {
  getItem: (clave) => guardado[clave] ?? null,
  setItem: (clave, valor) => {
    guardado[clave] = String(valor);
  },
  removeItem: (clave) => {
    delete guardado[clave];
  },
  clear: () => {
    for (const clave of Object.keys(guardado)) delete guardado[clave];
  },
});

const {
  ESPERA_TRAS_UN_FALLO_MS,
  VIGENCIA_DEL_EN_CURSO_MS,
  lanzaElRefrescoAlAbrir,
  lanzaElRefrescoDeHandicap,
  queRefrescoToca,
  apuntaElRefrescoAlEntrar,
  recogeElHandicapPorPedir,
  reiniciaElRefrescoDeHandicap,
  EVENTO_HANDICAP_POR_PEDIR,
  EVENTO_HANDICAP_AL_DIA,
} = await import('./refrescoDeHandicap');
const { olvidaElRefrescoDeHandicap, RECORDATORIO_HANDICAP } =
  await import('./refrescoDeHandicapApuntes');

const DIA = 'handicap_refrescado_el';
const HOY = '2026-12-21';
const AYER = '2026-12-20';

const escucha = (evento) => {
  const aviso = vi.fn();
  window.addEventListener(evento, aviso);
  return {
    aviso,
    quita: () => window.removeEventListener(evento, aviso),
  };
};

describe('lanzaElRefrescoAlAbrir · una vez al día por dispositivo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    reiniciaElRefrescoDeHandicap();
    // 00:30 en Madrid del 22 es aún el 21 en UTC: el día es el del servidor
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T23:30:00Z'));
    refresco.mockResolvedValue({ needsHandicap: false, handicap: 18 });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('A1: sin apunte del día, pide y, al contestar, apunta hoy (UTC)', async () => {
    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(refresco).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(DIA)).toBe(HOY);
  });

  it('A2: con el apunte de hoy no pide nada', async () => {
    localStorage.setItem(DIA, HOY);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(refresco).not.toHaveBeenCalled();
  });

  it('A3: con el apunte de ayer, pide', async () => {
    localStorage.setItem(DIA, AYER);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(refresco).toHaveBeenCalledTimes(1);
  });

  it('A4: recién entrado pide aunque ya se refrescara hoy', async () => {
    localStorage.setItem(DIA, HOY);
    apuntaElRefrescoAlEntrar();

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(refresco).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('refrescar_handicap')).toBeNull();
  });

  it('A5: sin conexión no pide ni apunta, y resuelve', async () => {
    vi.spyOn(globalThis.navigator, 'onLine', 'get').mockReturnValue(false);
    apuntaElRefrescoAlEntrar();

    await expect(
      lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 }),
    ).resolves.toBeUndefined();

    expect(refresco).not.toHaveBeenCalled();
    expect(localStorage.getItem(DIA)).toBeNull();
    // El apunte de entrar se queda para cuando vuelva la red
    expect(localStorage.getItem('refrescar_handicap')).toBe('true');
  });

  it.each([
    ['sin respuesta', new Error('Failed to fetch')],
    ['un 5xx', Object.assign(new Error('Unavailable'), { status: 503 })],
  ])(
    'A6: %s no apunta el día: se reintenta en el próximo arranque',
    async (_, error) => {
      refresco.mockRejectedValue(error);

      await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

      expect(localStorage.getItem(DIA)).toBeNull();
    },
  );

  it.each([404, 422])(
    'A7: un %s no cambia en el día: apunta el día y hoy no se insiste',
    async (status) => {
      refresco.mockRejectedValue(Object.assign(new Error('x'), { status }));

      await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

      expect(localStorage.getItem(DIA)).toBe(HOY);
    },
  );

  it.each([401, 403, 429])(
    'A7b: un %s puede arreglarse: no apunta el día',
    async (status) => {
      refresco.mockRejectedValue(Object.assign(new Error('x'), { status }));

      await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

      expect(localStorage.getItem(DIA)).toBeNull();
    },
  );

  it('A8: con el almacenamiento bloqueado no rompe: pide y resuelve', async () => {
    const bloqueado = () => {
      throw new Error('SecurityError');
    };
    vi.spyOn(localStorage, 'getItem').mockImplementation(bloqueado);
    vi.spyOn(localStorage, 'setItem').mockImplementation(bloqueado);
    vi.spyOn(localStorage, 'removeItem').mockImplementation(bloqueado);

    await expect(
      lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 }),
    ).resolves.toBeUndefined();
    expect(refresco).toHaveBeenCalledTimes(1);
  });

  it('A9: al abrir, sin hándicap y sin descartarlo, lo deja para el panel y avisa', async () => {
    refresco.mockResolvedValue({ needsHandicap: true, handicap: null });
    const { aviso, quita } = escucha(EVENTO_HANDICAP_POR_PEDIR);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: null });

    quita();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(recogeElHandicapPorPedir()).toBeNull();
  });

  it('A10: al abrir, si ya lo descartó («Ahora no»), el modal no sale cada día', async () => {
    refresco.mockResolvedValue({ needsHandicap: true, handicap: null });
    localStorage.setItem(RECORDATORIO_HANDICAP, 'true');
    // Lo que dejó pendiente un login (el panel aún no lo recogió) no se toca:
    // borrarlo perdería el modal de ese login
    localStorage.setItem('pedir_handicap', JSON.stringify({ handicap: 9 }));
    const { aviso, quita } = escucha(EVENTO_HANDICAP_POR_PEDIR);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: null });

    quita();
    expect(aviso).not.toHaveBeenCalled();
    expect(recogeElHandicapPorPedir()).toBe(9);
    // El recordatorio de «Requiere tu atención» sigue
    expect(localStorage.getItem(RECORDATORIO_HANDICAP)).toBe('true');
    expect(localStorage.getItem(DIA)).toBe(HOY);
  });

  it('A11: al abrir, si ya tiene hándicap (no ES, la RFEG no lo da), no lo pide', async () => {
    refresco.mockResolvedValue({ needsHandicap: true, handicap: 22.1 });
    localStorage.setItem('pedir_handicap', JSON.stringify({ handicap: 9 }));
    const { aviso, quita } = escucha(EVENTO_HANDICAP_POR_PEDIR);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 22.1 });

    quita();
    expect(aviso).not.toHaveBeenCalled();
    expect(recogeElHandicapPorPedir()).toBe(9);
  });

  it('A12: al abrir, si la RFEG da otro, recarga la sesión y avisa «al día»', async () => {
    refresco.mockResolvedValue({ needsHandicap: false, handicap: 11.8 });
    localStorage.setItem(RECORDATORIO_HANDICAP, 'true');
    const { aviso, quita } = escucha(EVENTO_HANDICAP_AL_DIA);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    quita();
    expect(consulta).toHaveBeenCalledWith({ forzar: true });
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(RECORDATORIO_HANDICAP)).toBeNull();
  });

  it('A13: tras entrar, el modal sale aunque lo descartara antes (como hoy)', async () => {
    refresco.mockResolvedValue({ needsHandicap: true, handicap: 22.1 });
    localStorage.setItem(RECORDATORIO_HANDICAP, 'true');
    apuntaElRefrescoAlEntrar();
    const { aviso, quita } = escucha(EVENTO_HANDICAP_POR_PEDIR);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 22.1 });

    quita();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(recogeElHandicapPorPedir()).toBe(22.1);
  });

  it('A14: la respuesta de una cuenta que ya salió no apunta el día', async () => {
    let responder;
    refresco.mockReturnValue(
      new Promise((resolver) => {
        responder = resolver;
      }),
    );

    const enVuelo = lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });
    olvidaElRefrescoDeHandicap();
    responder({ needsHandicap: false, handicap: 18 });
    await enVuelo;

    expect(localStorage.getItem(DIA)).toBeNull();
  });

  it('A15: con el de entrar en vuelo, el de abrir no manda otro', async () => {
    let responder;
    refresco.mockReturnValue(
      new Promise((resolver) => {
        responder = resolver;
      }),
    );
    apuntaElRefrescoAlEntrar();

    const deEntrar = lanzaElRefrescoDeHandicap({ handicapDeAntes: 18 });
    const deAbrir = lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });
    responder({ needsHandicap: false, handicap: 18 });
    await Promise.all([deEntrar, deAbrir]);

    expect(refresco).toHaveBeenCalledTimes(1);
  });

  it('A16: el refresco de entrar también apunta el día: el arranque de después no repite', async () => {
    apuntaElRefrescoAlEntrar();
    await lanzaElRefrescoDeHandicap({ handicapDeAntes: 18 });

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(refresco).toHaveBeenCalledTimes(1);
  });
});

describe('queRefrescoToca', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T23:30:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Q1: recién entrado, el de entrar, aunque ya se refrescara hoy', () => {
    localStorage.setItem(DIA, HOY);
    apuntaElRefrescoAlEntrar();
    expect(queRefrescoToca()).toBe('entrar');
  });

  it('Q2: sin respuesta hoy, el del día; con ella, ninguno', () => {
    expect(queRefrescoToca()).toBe('dia');
    localStorage.setItem(DIA, AYER);
    expect(queRefrescoToca()).toBe('dia');
    localStorage.setItem(DIA, HOY);
    expect(queRefrescoToca()).toBeNull();
  });

  it('Q3: sin conexión, ninguno', () => {
    vi.spyOn(globalThis.navigator, 'onLine', 'get').mockReturnValue(false);
    apuntaElRefrescoAlEntrar();
    expect(queRefrescoToca()).toBeNull();
  });
});

describe('al cerrar sesión', () => {
  it('O1: también se olvida el apunte del día', () => {
    localStorage.setItem(DIA, HOY);
    olvidaElRefrescoDeHandicap();
    expect(localStorage.getItem(DIA)).toBeNull();
  });
});

describe('apuntaElRefrescoAlEntrar', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('E1: deja el apunte de entrar y olvida el de la versión anterior', () => {
    localStorage.setItem('needs_handicap', 'true');

    apuntaElRefrescoAlEntrar();

    expect(localStorage.getItem('refrescar_handicap')).toBe('true');
    expect(localStorage.getItem('needs_handicap')).toBeNull();
  });

  it('E2: con el almacenamiento bloqueado no rompe la entrada', () => {
    const bloqueado = () => {
      throw new Error('SecurityError');
    };
    vi.spyOn(localStorage, 'setItem').mockImplementation(bloqueado);
    vi.spyOn(localStorage, 'removeItem').mockImplementation(bloqueado);

    expect(() => apuntaElRefrescoAlEntrar()).not.toThrow();
  });
});

describe('tras un fallo y con varias pestañas (code-review)', () => {
  const FALLO = 'handicap_refresco_fallo_el';
  const EN_CURSO = 'handicap_refresco_en_curso';
  const AHORA = new Date('2026-12-21T10:00:00Z').getTime();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    reiniciaElRefrescoDeHandicap();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AHORA);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('R0: las esperas tienen nombre: 30 min tras un fallo, 60 s el «en curso»', () => {
    expect(ESPERA_TRAS_UN_FALLO_MS).toBe(30 * 60 * 1000);
    expect(VIGENCIA_DEL_EN_CURSO_MS).toBe(60 * 1000);
  });

  it.each([
    ['sin respuesta', undefined],
    ['un 5xx', 503],
    ['un 401', 401],
    ['un 403', 403],
    ['un 429', 429],
  ])('R1: tras %s no se reintenta hasta pasados 30 min', async (_, status) => {
    refresco.mockRejectedValue(Object.assign(new Error('x'), { status }));

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(localStorage.getItem(FALLO)).toBe(String(AHORA));
    vi.setSystemTime(AHORA + ESPERA_TRAS_UN_FALLO_MS - 1);
    expect(queRefrescoToca()).toBeNull();
    vi.setSystemTime(AHORA + ESPERA_TRAS_UN_FALLO_MS);
    expect(queRefrescoToca()).toBe('dia');
  });

  it('R2: la espera vale también para el de entrar que quedó pendiente', async () => {
    apuntaElRefrescoAlEntrar();
    refresco.mockRejectedValue(new Error('Failed to fetch'));

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(localStorage.getItem('refrescar_handicap')).toBe('true');
    expect(queRefrescoToca()).toBeNull();
  });

  it('R3: un inicio de sesión nuevo no espera por el fallo de antes', () => {
    localStorage.setItem(FALLO, String(AHORA));

    apuntaElRefrescoAlEntrar();

    expect(queRefrescoToca()).toBe('entrar');
  });

  it('R4: una respuesta olvida el fallo', async () => {
    localStorage.setItem(FALLO, String(AHORA - ESPERA_TRAS_UN_FALLO_MS));
    refresco.mockResolvedValue({ needsHandicap: false, handicap: 18 });

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });

    expect(localStorage.getItem(FALLO)).toBeNull();
  });

  it('R5: un 429 no es permanente: el apunte de entrar (y su modal) se queda', async () => {
    apuntaElRefrescoAlEntrar();
    refresco.mockRejectedValue(Object.assign(new Error('x'), { status: 429 }));

    await lanzaElRefrescoDeHandicap({ handicapDeAntes: 18 });

    expect(localStorage.getItem('refrescar_handicap')).toBe('true');
  });

  it('R6: un 403 sí lo es: el apunte de entrar se borra', async () => {
    apuntaElRefrescoAlEntrar();
    refresco.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }));

    await lanzaElRefrescoDeHandicap({ handicapDeAntes: 18 });

    expect(localStorage.getItem('refrescar_handicap')).toBeNull();
  });

  it('R7: un fallo de una cuenta que ya salió no apunta la espera', async () => {
    let fallar;
    refresco.mockReturnValue(
      new Promise((_, rechazar) => {
        fallar = rechazar;
      }),
    );
    const enVuelo = lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });
    olvidaElRefrescoDeHandicap();
    fallar(new Error('Failed to fetch'));
    await enVuelo;

    expect(localStorage.getItem(FALLO)).toBeNull();
  });

  it('C1: con uno en curso (otra pestaña), no toca ninguno durante 60 s', () => {
    localStorage.setItem(EN_CURSO, String(AHORA));
    apuntaElRefrescoAlEntrar();

    vi.setSystemTime(AHORA + VIGENCIA_DEL_EN_CURSO_MS - 1);
    expect(queRefrescoToca()).toBeNull();
    // Una pestaña que se cerró a medias no lo bloquea para siempre
    vi.setSystemTime(AHORA + VIGENCIA_DEL_EN_CURSO_MS);
    expect(queRefrescoToca()).toBe('entrar');
  });

  it('C2: lo apunta antes de pedir y lo quita al acabar', async () => {
    let responder;
    refresco.mockReturnValue(
      new Promise((resolver) => {
        responder = resolver;
      }),
    );

    const enVuelo = lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });
    // La hora, legible, y un token de la petición
    expect(localStorage.getItem(EN_CURSO)).toMatch(new RegExp(`^${AHORA}:.+`));
    expect(queRefrescoToca()).toBeNull();
    responder({ needsHandicap: false, handicap: 18 });
    await enVuelo;

    expect(localStorage.getItem(EN_CURSO)).toBeNull();
  });

  it('C3: al acabar no quita el «en curso» que otra pestaña apuntó después', async () => {
    let responder;
    refresco.mockReturnValue(
      new Promise((resolver) => {
        responder = resolver;
      }),
    );

    const enVuelo = lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });
    localStorage.setItem(EN_CURSO, String(AHORA + 5));
    responder({ needsHandicap: false, handicap: 18 });
    await enVuelo;

    expect(localStorage.getItem(EN_CURSO)).toBe(String(AHORA + 5));
  });

  it('C4: con dos solapadas en el mismo milisegundo, la primera en acabar no borra la marca de la segunda', async () => {
    let responderA;
    let responderB;
    refresco
      .mockReturnValueOnce(
        new Promise((resolver) => {
          responderA = resolver;
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolver) => {
          responderB = resolver;
        }),
      );

    const a = lanzaElRefrescoAlAbrir({ handicapDeAntes: 18 });
    // Sale la cuenta y entra otra: su petición no se junta con la de antes
    olvidaElRefrescoDeHandicap();
    apuntaElRefrescoAlEntrar();
    const b = lanzaElRefrescoDeHandicap({ handicapDeAntes: 18 });
    const deB = localStorage.getItem(EN_CURSO);
    responderA({ needsHandicap: false, handicap: 18 });
    await a;

    expect(refresco).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(EN_CURSO)).toBe(deB);
    expect(queRefrescoToca()).toBeNull();
    responderB({ needsHandicap: false, handicap: 18 });
    await b;
    expect(localStorage.getItem(EN_CURSO)).toBeNull();
  });
});
