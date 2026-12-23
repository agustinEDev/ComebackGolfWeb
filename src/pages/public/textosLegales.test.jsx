import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { readFileSync } from 'node:fs';
import es from '../../i18n/locales/es/legal.json';
import en from '../../i18n/locales/en/legal.json';
import perfilEs from '../../i18n/locales/es/profile.json';
import perfilEn from '../../i18n/locales/en/profile.json';

const perfiles = { es: perfilEs, en: perfilEn };

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
vi.mock('../../components/layout/Header', () => ({ default: () => null }));
vi.mock('../../components/layout/Footer', () => ({ default: () => null }));
// «Volver» tira el `user` de una sesion muerta, y vive bajo el AuthProvider
vi.mock('../../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ clearAuth: vi.fn() }),
}));

const { default: Privacy } = await import('./Privacy');
const { default: Terms } = await import('./Terms');
const { default: Cookies } = await import('./Cookies');
const { default: LegalNotice } = await import('./LegalNotice');

/**
 * Privacidad, Términos y Cookies tras la auditoría legal del 20 oct 2026.
 *
 * Se mira el texto de los dos idiomas: lo que dice la política es lo que hay que
 * fijar, y una traducción que se queda atrás promete otra cosa.
 */

const IDIOMAS = [
  ['es', es],
  ['en', en],
];

const texto = (bloque) => JSON.stringify(bloque);

const TITULAR = [
  'Agustín Estévez Domínguez',
  '76826889N',
  'Germán Adrio Sobrido, 10 - 1D',
  '36003 Pontevedra',
];
// El de contacto; los datos personales del titular, solo en el Aviso Legal (6 nov 2026)
const CORREO = 'hola@comebackgolf.com';

describe('cada página pinta todas las secciones de su texto', () => {
  // Las páginas recorren una lista de secciones escrita a mano: una sección
  // nueva en el JSON que no se añade a la lista no sale en pantalla
  it.each([
    ['privacy', Privacy],
    ['terms', Terms],
    ['cookies', Cookies],
  ])('%s', (bloque, Pagina) => {
    render(
      <MemoryRouter>
        <Pagina />
      </MemoryRouter>,
    );

    const secciones = Object.keys(es[bloque]).filter((k) =>
      k.startsWith('section'),
    );
    const pintadas = screen
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent);

    expect(pintadas).toEqual(secciones.map((s) => `${bloque}.${s}.title`));
  });
});

describe('L1 · salir del documento sin pasar por la portada', () => {
  // Desde el perfil de la aplicación instalada no hay botón atrás del navegador:
  // sin esto, la única salida era el logo, que lleva a la portada
  it.each([
    ['privacy', Privacy],
    ['terms', Terms],
    ['cookies', Cookies],
    ['legalNotice', LegalNotice],
  ])('%s lleva «Volver» encima del título', (_bloque, Pagina) => {
    render(
      <MemoryRouter>
        <Pagina />
      </MemoryRouter>,
    );

    const volver = screen.getByRole('button', { name: 'volver' });
    const titulo = screen.getByRole('heading', { level: 1 });

    expect(
      volver.compareDocumentPosition(titulo) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe('Política de Privacidad', () => {
  it.each(IDIOMAS)(
    'P1 (%s): identifica al responsable con su nombre y el correo, y remite al Aviso Legal',
    (_i, textos) => {
      const p = texto(textos.privacy);

      for (const dato of [TITULAR[0], CORREO]) expect(p).toContain(dato);
      for (const dato of TITULAR.slice(1)) expect(p).not.toContain(dato);
      expect(p).toMatch(/Aviso Legal|Legal Notice/);
    },
  );

  it.each([
    [
      'es',
      es,
      [/contrato/i, /interés legítimo/i, /consentimiento/i, /geolocalizaci/i],
    ],
    ['en', en, [/contract/i, /legitimate interest/i, /consent/i, /location/i]],
  ])(
    'P2 (%s): da la base legal de cada tratamiento',
    (_i, textos, patrones) => {
      const p = texto(textos.privacy);

      for (const patron of patrones) expect(p).toMatch(patron);
    },
  );

  it.each([
    [
      'es',
      es,
      [/Marco de Privacidad de Datos/i, /cláusulas contractuales tipo/i],
    ],
    ['en', en, [/Data Privacy Framework/i, /standard contractual clauses/i]],
  ])(
    'P3 (%s): nombra a los proveedores y las transferencias internacionales',
    (_i, textos, patrones) => {
      const p = texto(textos.privacy);

      for (const proveedor of [
        'Render',
        'Sentry',
        'Mailgun',
        'Resend',
        'Brevo',
        'Cloudflare',
        'Google',
      ]) {
        expect(p).toContain(proveedor);
      }
      for (const patron of patrones) expect(p).toMatch(patron);
    },
  );

  it.each([
    [
      'es',
      es,
      [
        /RFEG/,
        /a petición/i,
        /geolocalizaci/i,
        /foto/i,
        /amistades|amigos/i,
        /competiciones públicas/i,
        /Session Replay/,
      ],
    ],
    [
      'en',
      en,
      [
        /RFEG/,
        /at your request/i,
        /location/i,
        /photo/i,
        /friends/i,
        /public competitions/i,
        /Session Replay/,
      ],
    ],
  ])(
    'P4 (%s): hándicap de la RFEG, ubicación, fotos, amistades, resultados públicos y Replay',
    (_i, textos, patrones) => {
      const p = texto(textos.privacy);

      for (const patron of patrones) expect(p).toMatch(patron);
    },
  );

  it.each([
    [
      'es',
      es,
      /género/i,
      /obligatorio/i,
      /barras/i,
      /género \(opcional\)|género.{0,20}opcional/i,
    ],
    [
      'en',
      en,
      /gender/i,
      /required/i,
      /tees/i,
      /gender \(optional\)|gender.{0,20}optional/i,
    ],
  ])(
    'P5 (%s): el género es obligatorio y se dice para qué',
    (_i, textos, genero, obligatorio, barras, opcional) => {
      const p = texto(textos.privacy);

      expect(p).toMatch(genero);
      expect(p).toMatch(obligatorio);
      expect(p).toMatch(barras);
      expect(p).not.toMatch(opcional);
    },
  );

  it.each([
    ['es', es, /portabilidad/i, /un mes/i, 'Perfil → Eliminar mi cuenta'],
    ['en', en, /portability/i, /one month/i, 'Profile → Delete my account'],
  ])(
    'P6 (%s): la cuenta se elimina desde la aplicación o en /delete-account (1 dic 2026); el correo sigue de alternativa y la portabilidad se pide por él',
    (_i, textos, portabilidad, plazo, desdeElPerfil) => {
      // Los dos apartados, cada uno por sí mismo: el 9 (qué pasa) y el 10 (derechos)
      for (const apartado of [
        textos.privacy.section9.content,
        textos.privacy.section10.content,
      ]) {
        expect(apartado).toContain(desdeElPerfil);
        expect(apartado).toContain('www.comebackgolf.com/delete-account');
        expect(apartado).toContain(CORREO);
      }
      const p = texto(textos.privacy);
      expect(p).toMatch(portabilidad);
      expect(p).toMatch(plazo);
    },
  );

  it.each([
    ['es', es, /en el navegador o en la aplicación/],
    ['en', en, /in your browser or in the app/],
  ])(
    'P8 (%s): la ubicación, también la que se permite en la aplicación',
    (_i, textos, tambienLaApp) => {
      expect(textos.privacy.section5.content).toMatch(tambienLaApp);
    },
  );

  it.each(IDIOMAS)('P7 (%s): derecho a reclamar ante la AEPD', (_i, textos) => {
    const p = texto(textos.privacy);

    expect(p).toContain('AEPD');
    expect(p).toContain('www.aepd.es');
  });

  // Cookies cambió el 16 nov 2026 (plazos de lo guardado sin cobertura,
  // FS-03). Privacidad, Términos y Aviso legal, el 24 nov 2026 (el servicio
  // pasa a llamarse Comeback Golf) y el 27 nov 2026 (contacto hola@).
  // Privacidad y Aviso legal, el 1 dic 2026: la RFEG también se consulta al
  // registrarse y al entrar. Y el mismo día Privacidad y Términos: la cuenta se
  // elimina desde la aplicación y a un jugador se le denuncia desde su perfil. Y el 2 dic 2026,
  // Privacidad y Términos: eliminar la cuenta la anonimiza, salvo con algo en juego.
  // Y el 3 dic 2026, Privacidad y Cookies: entrar con Apple (ADR-016). Y el 5 dic
  // 2026, Privacidad: los avisos del móvil, el idioma y la zona horaria (ADR-018).
  // Y el 8 dic 2026, Cookies: el «Ahora no» de la pantalla al abrir (ADR-019).
  // Y el 23 dic 2026, Privacidad: la licencia de la ficha confirmada de la RFEG
  it.each([
    [
      'es',
      es,
      '23 de diciembre de 2026',
      '2 de diciembre de 2026',
      '8 de diciembre de 2026',
      '1 de diciembre de 2026',
    ],
    [
      'en',
      en,
      '23 December 2026',
      '2 December 2026',
      '8 December 2026',
      '1 December 2026',
    ],
  ])(
    'fecha de la última actualización (%s)',
    (_i, textos, privacidad, terminos, cookies, avisoLegal) => {
      expect(textos.privacy.lastUpdated).toContain(privacidad);
      expect(textos.terms.lastUpdated).toContain(terminos);
      expect(textos.cookies.lastUpdated).toContain(cookies);
      expect(textos.legalNotice.lastUpdated).toContain(avisoLegal);
    },
  );

  it.each(IDIOMAS)(
    'el servicio se llama Comeback Golf en los tres documentos (%s)',
    (_i, textos) => {
      for (const doc of [textos.terms, textos.privacy, textos.legalNotice]) {
        expect(texto(doc)).toContain('Comeback Golf');
        expect(texto(doc)).not.toMatch(/RyderCupFriends \(|Ryder Cup/);
      }
    },
  );
});

describe('Términos de Servicio', () => {
  it.each(IDIOMAS)(
    'T1 (%s): remiten al titular del Aviso Legal, sin sus datos personales',
    (_i, textos) => {
      const t = texto(textos.terms);

      expect(t).toContain(CORREO);
      expect(t).toMatch(/Aviso Legal|Legal Notice/);
      for (const dato of TITULAR) expect(t).not.toContain(dato);
      expect(t).not.toMatch(
        /operado por RyderCupFriends|operated by RyderCupFriends/i,
      );
    },
  );

  it.each([
    ['es', es, /antelación/i, /efectivas? inmediatamente|efecto inmediato/i],
    ['en', en, /notice/i, /effective immediately|immediate effect/i],
  ])(
    'T2 (%s): los cambios se avisan con antelación',
    (_i, textos, antelacion, inmediato) => {
      const t = texto(textos.terms);

      expect(t).toMatch(antelacion);
      expect(t).not.toMatch(inmediato);
    },
  );

  it.each([
    ['es', es, [/dolo/i, /culpa grave/i, /consumidor/i]],
    ['en', en, [/wilful misconduct/i, /gross negligence/i, /consumer/i]],
  ])(
    'T3 (%s): la responsabilidad limitada no excluye dolo, culpa grave ni los derechos del consumidor',
    (_i, textos, patrones) => {
      const t = texto(textos.terms);

      for (const patron of patrones) expect(t).toMatch(patron);
    },
  );

  it.each([
    ['es', es, /ley española/i, /país de residencia/i, /denunciar/i],
    ['en', en, /Spanish law/i, /country of residence/i, /report/i],
  ])(
    'T4 (%s): ley española sin quitar al consumidor los derechos de su país, y cómo denunciar contenidos',
    (_i, textos, ley, residencia, denunciar) => {
      const t = texto(textos.terms);

      expect(t).toMatch(ley);
      expect(t).toMatch(residencia);
      expect(t).toMatch(denunciar);
      expect(t).toContain(CORREO);
    },
  );

  it.each([
    ['es', es, 'Perfil → Eliminar mi cuenta'],
    ['en', en, 'Profile → Delete my account'],
  ])(
    'T5 (%s): la baja, desde la aplicación o en /delete-account, y por correo (1 dic 2026)',
    (_i, textos, desdeElPerfil) => {
      const baja = textos.terms.section8.content;

      expect(baja).toContain(desdeElPerfil);
      expect(baja).toContain('www.comebackgolf.com/delete-account');
      expect(baja).toContain(CORREO);
    },
  );

  it.each([
    [
      'es',
      es,
      /denunciar a cualquier jugador desde su perfil/i,
      /titular revisa las denuncias/i,
    ],
    [
      'en',
      en,
      /report any player from their profile/i,
      /owner reviews reports/i,
    ],
  ])(
    'T6 (%s): a cualquier jugador se le denuncia desde su perfil, y las denuncias las revisa el titular',
    (_i, textos, desdeSuPerfil, revisa) => {
      const conducta = textos.terms.section4.content;

      expect(conducta).toMatch(desdeSuPerfil);
      expect(conducta).toMatch(revisa);
    },
  );
});

describe('Política de Cookies', () => {
  it.each([
    ['es', es, /pueden establecer sus propias cookies/i],
    ['en', en, /may set their own cookies/i],
  ])(
    'C1 (%s): explica Session Replay y concreta la cookie de Cloudflare',
    (_i, textos, vago) => {
      const c = texto(textos.cookies);

      expect(c).toContain('Session Replay');
      expect(c).toContain('__cf_bm');
      expect(c).not.toMatch(vago);
    },
  );
});

// Revisión de la auditoría (decisiones de Agustín): los textos dicen lo que el
// backend hace de verdad
describe('lo que pasa al pedir la baja (B1)', () => {
  const bloques = (textos) => [
    textos.privacy.section9.content,
    textos.privacy.section10.content,
    textos.terms.section8.content,
  ];

  it.each([
    [
      'es',
      es,
      /jugador eliminado/i,
      /no se puede eliminar mientras/i,
      /un mes/i,
      /resultados/i,
      /tarjetas/i,
      /competiciones que (has )?creado|competiciones creadas/i,
    ],
    [
      'en',
      en,
      /jugador eliminado/i,
      /cannot be deleted while/i,
      /one month/i,
      /results/i,
      /scorecards/i,
      /competitions you (have )?created/i,
    ],
  ])(
    // 2 dic 2026 (Agustín): ya no se desactiva; se borran los datos personales y lo
    // que necesitan los demás queda a nombre de «Jugador eliminado»
    '%s: se borra, lo de los demás queda como «Jugador eliminado», no mientras haya algo en juego',
    (_i, textos, ...patrones) => {
      const todo = bloques(textos).join(' ');

      for (const patron of patrones) expect(todo).toMatch(patron);
    },
  );

  // Cada texto lo dice por sí mismo: quien lee los Términos no tiene por qué
  // leer la Política de Privacidad (una mutación lo demostró: borrar la
  // desactivación de la Privacidad pasaba porque los Términos la decían)
  it.each([
    ['es', es, /jugador eliminado/i, /se conservan/i],
    ['en', en, /jugador eliminado/i, /kept/i],
  ])(
    '%s: la Privacidad y los Términos dicen cada uno qué se conserva y a nombre de quién',
    (_i, textos, desactiva, conserva) => {
      for (const bloque of [
        textos.privacy.section9.content,
        textos.terms.section8.content,
      ]) {
        expect(bloque).toMatch(desactiva);
        expect(bloque).toMatch(conserva);
      }
    },
  );

  it.each([
    [
      'es',
      es,
      /anonimiz/i,
      /eliminamos tus datos personales en el plazo de un mes/i,
    ],
    ['en', en, /anonymi[sz]/i, /erase your personal data within one month/i],
  ])(
    '%s: ni «anonimizados» ni «se borra todo en un mes»',
    (_i, textos, anonimo, todoEnUnMes) => {
      const todo = bloques(textos).join(' ');

      expect(todo).not.toMatch(anonimo);
      expect(todo).not.toMatch(todoEnUnMes);
    },
  );
});

describe('cuándo se consulta la RFEG (M3)', () => {
  it.each([
    [
      'es',
      es,
      [
        /a petición/i,
        /organizador/i,
        /cierr\w* (de )?las inscripciones/i,
        /capitanes/i,
        /España/,
        /personalizado/i,
        // Y al registrarte y al entrar, que también consultan (1 dic 2026)
        /al registrarte/i,
        /al entrar[^.]*no se ha actualizado ese día/i,
        /genera los partidos/i,
      ],
      /a mano/i,
    ],
    [
      'en',
      en,
      [
        /at your request/i,
        /organiser/i,
        /enrolment closes|closing enrolment/i,
        /captains/i,
        /Spain/,
        /custom handicap/i,
        /when you sign up/i,
        /when you sign in[^.]*not been updated that day/i,
        /generates the matches/i,
      ],
      /manually/i,
    ],
  ])(
    '%s: a petición, por el organizador y al cerrar inscripciones o nombrar capitanes',
    (_i, textos, patrones, aMano) => {
      const texto = textos.privacy.section4.content;

      for (const patron of patrones) expect(texto).toMatch(patron);
      expect(texto).not.toMatch(aMano);
      // Ni una promesa que el código no cumple: el límite es «no actualizado ese
      // día», no «una consulta al día» (revisión, 1 dic 2026)
      expect(texto).not.toMatch(/una vez al día|once a day/i);
    },
  );
});

// La ficha confirmada de la RFEG (23 dic 2026): se guarda su licencia y se
// busca por ella; se quita desde el perfil y se conserva al cambiar de país
describe('la licencia de la ficha federativa (privacidad)', () => {
  it.each([
    [
      'es',
      es,
      /número de tu licencia federativa/i,
      [
        /número de licencia, si has confirmado tu ficha/i,
        /ninguna se asigna sin que la confirmes/i,
        /guardamos su número de licencia/i,
        /No soy yo/,
        /cambias de país la conservamos/i,
        /no estás federado/i,
      ],
    ],
    [
      'en',
      en,
      /your federation licence number/i,
      [
        /licence number, if you have confirmed your record/i,
        /none is assigned unless you confirm it/i,
        /we store its licence number/i,
        /Not me/,
        /change country we keep it/i,
        /not federated/i,
      ],
    ],
  ])(
    '%s: qué se guarda y cómo se quita',
    (_i, textos, enLosDatos, patrones) => {
      expect(textos.privacy.section2.content).toMatch(enLosDatos);
      for (const patron of patrones)
        expect(textos.privacy.section4.content).toMatch(patron);
    },
  );
});

describe('servidores de ortofotos como destinatarios (M4)', () => {
  it.each([
    ['es', es, /dirección IP/i, /mapa/i],
    ['en', en, /IP address/i, /map/i],
  ])('%s: reciben la IP al ver el mapa del hoyo', (_i, textos, ip, mapa) => {
    const texto = textos.privacy.section7.content;

    expect(texto).toMatch(ip);
    expect(texto).toMatch(mapa);
    for (const servidor of ['IGN', 'PNOA', 'ICGC', 'geoEuskadi', 'IDENA'])
      expect(texto).toContain(servidor);
  });
});

describe('contraseña (B-3)', () => {
  it.each([
    ['es', es, /forma segura \(hash\)/, /cifrada/i],
    ['en', en, /securely \(hashed\)/, /encrypted/i],
  ])('%s: se guarda con hash, no «cifrada»', (_i, textos, hash, cifrada) => {
    expect(textos.privacy.section2.content).toMatch(hash);
    expect(textos.privacy.section2.content).not.toMatch(cifrada);
  });
});

// Decisión de Agustín (20 oct 2026): la edad mínima es 16 años, la misma que
// declara la casilla del registro, y no se pide consentimiento paterno a los
// menores de 18
describe('edad mínima en los Términos', () => {
  it.each([
    ['es', es, /16 años/, /padres|tutores|consentimiento paterno|menor de 18/i],
    ['en', en, /\b16\b/, /parents|guardians|parental consent|under 18/i],
  ])(
    '%s: 16 años, sin consentimiento paterno para menores de 18',
    (_i, textos, dieciseis, paterno) => {
      const t = texto(textos.terms);

      expect(t).toMatch(dieciseis);
      expect(t).not.toMatch(paterno);
    },
  );
});

// Revisión: el almacenamiento local no guarda solo preferencias. Lo que guarda
// de verdad (AuthContext, loUltimoConocido, scoringOfflineQueue, golpesPerdidos,
// LocalStorageHole*Store, cachés del mapa y de la ubicación, i18n) y qué se
// borra al cerrar sesión (clearAuth y las salidas forzadas)
describe('almacenamiento local, descrito con exactitud', () => {
  const casos = [
    [
      'es',
      es,
      [
        /datos de tu usuario/i,
        /anotaciones pendientes de enviar/i,
        /mapa del hoyo/i,
        /ubicación de los campos/i,
        /reportes y muestras de hoyos/i,
        /idioma/i,
        /se borran al cerrar sesión/i,
        /no se borran al cerrar sesión/i,
        /no requiere\w* consentimiento/i,
      ],
      /para tus preferencias, como el idioma|para recordar preferencias/i,
    ],
    [
      'en',
      en,
      [
        /your user data/i,
        /scores waiting to be sent/i,
        /hole map/i,
        /location of courses/i,
        /hole reports and samples/i,
        /language/i,
        /deleted when you log out/i,
        /not deleted when you log out/i,
        /do not require consent|does not require consent/i,
      ],
      /for your preferences, such as the language|to remember preferences/i,
    ],
  ];

  it.each(casos)(
    '%s: la Política de Privacidad (apartado 8)',
    (_i, textos, patrones, soloPreferencias) => {
      const texto = textos.privacy.section8.content;

      for (const patron of patrones) expect(texto).toMatch(patron);
      expect(texto).not.toMatch(soloPreferencias);
    },
  );

  it.each(casos)(
    '%s: la Política de Cookies (apartado 1)',
    (_i, textos, patrones, soloPreferencias) => {
      const texto = textos.cookies.section1.content;

      for (const patron of patrones) expect(texto).toMatch(patron);
      expect(texto).not.toMatch(soloPreferencias);
    },
  );

  it.each([
    ['es', es, /guardamos tus preferencias \(idioma e interfaz\)/i],
    ['en', en, /we keep your preferences \(language and interface\)/i],
  ])('%s: el apartado 2 de Cookies no lo contradice', (_i, textos, viejo) => {
    expect(textos.cookies.section2.content).not.toMatch(viejo);
  });
});

describe('qué se borra al cerrar sesión, línea a línea', () => {
  // Una mutación demostró que buscarlo en todo el texto no basta: cambiar una
  // sola línea a «se borran» pasaba porque otras seguían diciendo «no se borran»
  const linea = (texto, patron) =>
    texto.split('\n').find((l) => patron.test(l)) ?? '';

  it.each([
    [
      'es',
      es,
      /datos de tu usuario/i,
      /anotaciones pendientes de enviar/i,
      /^- .*Se borran al cerrar sesión/,
      /No se borran al cerrar sesión/,
    ],
    [
      'en',
      en,
      /your user data/i,
      /scores waiting to be sent/i,
      /(It is|They are) deleted when you log out/,
      /not deleted when you log out/,
    ],
  ])(
    '%s: los datos del usuario se borran y las anotaciones pendientes no',
    (_i, textos, usuario, pendientes, seBorran, noSeBorran) => {
      for (const texto of [
        textos.privacy.section8.content,
        textos.cookies.section1.content,
      ]) {
        expect(linea(texto, usuario)).toMatch(seBorran);
        expect(linea(texto, usuario)).not.toMatch(noSeBorran);
        expect(linea(texto, pendientes)).toMatch(noSeBorran);
      }
    },
  );
});

// CodeRabbit (PR #922): el Aviso Legal y el resumen de datos de la Privacidad
// daban a entender que la RFEG solo se consulta a petición del jugador. Los
// casos son los de `privacy.section4`
describe('cuándo se consulta la RFEG, igual en todos los textos', () => {
  it.each([
    [
      'es',
      es,
      [
        /a petición del jugador/i,
        /organizador/i,
        /cierr\w* (de )?las inscripciones/i,
        /capitanes/i,
        /España/,
        /personalizado/i,
        /al registrarse/i,
        /al entrar[^.]*no se ha actualizado ese día/i,
        /genera los partidos/i,
      ],
      /solo a petición/i,
    ],
    [
      'en',
      en,
      [
        /at the player's request/i,
        /organiser/i,
        /enrolment closes/i,
        /captains/i,
        /Spain/,
        /custom handicap/i,
        /on sign-up/i,
        /on sign-in[^.]*not been updated that day/i,
        /generates the matches/i,
      ],
      /only (happens )?at/i,
    ],
  ])(
    '%s: el Aviso Legal (objeto y fuente RFEG) da los mismos casos',
    (_i, textos, patrones, soloAPeticion) => {
      for (const texto of [
        textos.legalNotice.section2.content,
        textos.legalNotice.section6.sources.rfeg.detail,
      ]) {
        for (const patron of patrones) expect(texto).toMatch(patron);
        expect(texto).not.toMatch(soloAPeticion);
      }
    },
  );

  it.each([
    ['es', es, /a tu petición o introducido a mano/i, /apartado 4/, /a mano/],
    ['en', en, /at your request or entered manually/i, /section 4/, /manually/],
  ])(
    '%s: el resumen de datos de la Privacidad remite al apartado 4 y mantiene el hándicap a mano',
    (_i, textos, viejo, remite, aMano) => {
      const texto = textos.privacy.section2.content;

      expect(texto).not.toMatch(viejo);
      expect(texto).toMatch(remite);
      expect(texto).toMatch(aMano);
    },
  );
});

// Decisión de Agustín (20 oct 2026): la prueba de aceptación de los Términos se
// cuenta en los datos que tratamos (2), en finalidades y bases (3) y en la
// conservación (9), sin contradecir el resto
describe('prueba de aceptación de los Términos', () => {
  const linea = (texto, patron) =>
    texto.split('\n').find((l) => patron.test(l)) ?? '';

  it.each([
    [
      'es',
      es,
      /prueba de aceptación/i,
      [
        /versión/i,
        /fecha/i,
        /correo electrónico/i,
        /dirección IP/i,
        /navegador/i,
      ],
    ],
    [
      'en',
      en,
      /proof of acceptance/i,
      [/version/i, /date/i, /email/i, /IP address/i, /browser/i],
    ],
  ])('%s (2): qué se guarda al aceptar', (_i, textos, prueba, datos) => {
    const l = linea(textos.privacy.section2.content, prueba);

    for (const patron of datos) expect(l).toMatch(patron);
  });

  it.each([
    [
      'es',
      es,
      /prueba de aceptación/i,
      [/acreditar/i, /6\.1\.c/, /6\.1\.f/, /reclamaciones/i],
    ],
    [
      'en',
      en,
      /proof of acceptance/i,
      [/prove/i, /6\.1\.c/, /6\.1\.f/, /claims/i],
    ],
  ])('%s (3): para qué y con qué base', (_i, textos, prueba, patrones) => {
    const l = linea(textos.privacy.section3.content, prueba);

    for (const patron of patrones) expect(l).toMatch(patron);
  });

  it.each([
    [
      'es',
      es,
      /prueba de aceptación/i,
      /3 años después de su borrado/i,
      /se borra por completo(?!, salvo)/i,
    ],
    [
      'en',
      en,
      /proof of acceptance/i,
      /3 years after (it is|its) deleted|3 years after deletion/i,
      /deleted entirely(?!, except)/i,
    ],
  ])(
    '%s (9): se conserva mientras exista la cuenta y 3 años después, sin contradecir el borrado completo',
    (_i, textos, prueba, plazo, contradiccion) => {
      const texto = textos.privacy.section9.content;

      expect(linea(texto, prueba)).toMatch(plazo);
      expect(texto).not.toMatch(contradiccion);
    },
  );

  it.each([
    ['es', es, /prueba de aceptación/i, /correo electrónico/i],
    ['en', en, /proof of acceptance/i, /email/i],
  ])(
    '%s (9): lo que se conserva tras el borrado incluye el email del momento de aceptar',
    (_i, textos, prueba, email) => {
      expect(linea(textos.privacy.section9.content, prueba)).toMatch(email);
    },
  );
});

// Revisión a fondo de la release (20 oct 2026)
describe('revisión de la release', () => {
  const linea = (texto, patron) =>
    texto.split('\n').find((l) => patron.test(l)) ?? '';

  // A2: la posición de la salida, cuando se confirma que se está en ella, viaja
  // como muestra anónima para mejorar los mapas (backend: golf_course_hole_samples,
  // sin usuario y solo con el día). Los reportes llevan puntos tocados en el
  // mapa, no la posición
  it.each([
    [
      'es',
      es,
      [
        /salida/i,
        /muestra/i,
        /sin ningún dato de quién/i,
        /solo el día/i,
        /reportes/i,
        /no tu posición/i,
      ],
      /para dos cosas/i,
    ],
    [
      'en',
      en,
      [
        /tee/i,
        /sample/i,
        /without any data on who/i,
        /only the day/i,
        /reports/i,
        /not your position/i,
      ],
      /for two things/i,
    ],
  ])(
    'A2 (%s): la ubicación, con su tercer uso, en el apartado 5',
    (_i, textos, patrones, dosCosas) => {
      const texto = textos.privacy.section5.content;

      for (const patron of patrones) expect(texto).toMatch(patron);
      expect(texto).not.toMatch(dosCosas);
    },
  );

  // Línea a línea: la frase de los reportes repite «sin ningún dato de quién» y
  // «solo el día», y tapaba a la de las muestras (mutación W2)
  it.each([
    [
      'es',
      es,
      /Mejorar los mapas/,
      /reportes de hoyo/i,
      /sin ningún dato de quién/i,
      /solo (con )?el día/i,
    ],
    [
      'en',
      en,
      /Improving the hole maps/,
      /hole reports/i,
      /without any data on who/i,
      /only the day/i,
    ],
  ])(
    'A2 (%s): la muestra y los reportes dicen cada uno que no guardan quién ni la hora',
    (_i, textos, muestra, reportes, sinQuien, dia) => {
      for (const patron of [muestra, reportes]) {
        const l = linea(textos.privacy.section5.content, patron);
        expect(l).toMatch(sinQuien);
        expect(l).toMatch(dia);
      }
    },
  );

  it.each([
    ['es', es, /mejorar los mapas/i, [/6\.1\.a/, /6\.1\.f/, /anónim/i]],
    ['en', en, /improve the maps/i, [/6\.1\.a/, /6\.1\.f/, /anonymous/i]],
  ])('A2 (%s): su base legal en el apartado 3', (_i, textos, uso, patrones) => {
    const l = linea(textos.privacy.section3.content, uso);

    for (const patron of patrones) expect(l).toMatch(patron);
  });

  it.each([
    ['es', es, /Ubicación/, /mapas/i],
    ['en', en, /Location/, /maps/i],
  ])(
    'A2 (%s): y en los datos que tratamos (apartado 2)',
    (_i, textos, ubicacion, mapas) => {
      expect(linea(textos.privacy.section2.content, ubicacion)).toMatch(mapas);
    },
  );

  // A3: hasta el 1 dic 2026 la supresión era a mano. Desde entonces la cuenta se
  // elimina desde la aplicación: se borra o se desactiva sola, y lo que queda
  // se suprime en el plazo de un mes. La prueba de los Términos, 3 años
  it.each([
    [
      'es',
      es,
      [/al momento/i, /no se puede eliminar mientras/i, /jugador eliminado/i],
      /3 años/i,
      /manualmente|se desactiva/i,
    ],
    [
      'en',
      en,
      [/at once/i, /cannot be deleted while/i, /jugador eliminado/i],
      /3 years/i,
      /manually|deactivated/i,
    ],
  ])(
    'A3 (%s): la baja dice lo que se hace, en Privacidad §9 y Términos §8',
    (_i, textos, patrones, tresAnos, aMano) => {
      for (const texto of [
        textos.privacy.section9.content,
        textos.terms.section8.content,
      ]) {
        for (const patron of patrones) expect(texto).toMatch(patron);
        expect(texto).not.toMatch(aMano);
      }
      expect(textos.privacy.section9.content).toMatch(tresAnos);
    },
  );

  // A4: la RFEG no tiene licencia: se cita como fuente
  it.each([
    ['es', es, /conforme a sus licencias/i, /RFEG[^.]*fuente|fuente[^.]*RFEG/i],
    ['en', en, /under their licen[cs]es/i, /RFEG[^.]*source|source[^.]*RFEG/i],
  ])(
    'A4 (%s): el Aviso Legal distingue las licencias de la cita de la RFEG',
    (_i, textos, licencias, fuente) => {
      const texto = textos.legalNotice.section4.content;
      const conLicencia =
        texto.split(/(?<=\.)\s/).find((f) => licencias.test(f)) ?? '';

      expect(texto).toMatch(fuente);
      expect(conLicencia).not.toMatch(/RFEG|campos|course data/i);
    },
  );

  // B2: el formulario de contacto llega por correo, con Mailgun (UE); ya no va a
  // GitHub, donde las issues eran públicas (6 nov 2026)
  it.each([
    [
      'es',
      es,
      /formulario de contacto/i,
      [/nombre/i, /correo|email/i, /mensaje/i],
      /Mailgun/,
      /UE/,
      /interés legítimo|consentimiento/i,
    ],
    [
      'en',
      en,
      /contact form/i,
      [/name/i, /email/i, /message/i],
      /Mailgun/,
      /EU/,
      /legitimate interest|consent/i,
    ],
  ])(
    'B2 (%s): contacto en datos (§2), proveedores (§7) y base (§3)',
    (_i, textos, contacto, datos, mailgun, ue, base) => {
      const enDatos = linea(textos.privacy.section2.content, contacto);
      for (const patron of datos) expect(enDatos).toMatch(patron);

      const enProveedores = linea(textos.privacy.section7.content, mailgun);
      expect(enProveedores).toMatch(contacto);
      expect(enProveedores).toMatch(ue);
      expect(textos.privacy.section7.content).not.toMatch(/GitHub/);

      expect(linea(textos.privacy.section3.content, contacto)).toMatch(base);
    },
  );

  // P1 (7 nov 2026): Resend y Brevo, respaldos de Mailgun para enviar correos, cada uno
  // en su línea de proveedores. Tras las revisiones, preciso: Resend es de EE. UU. y
  // envía desde la UE; Brevo registra aperturas y clics sin asociarlos a cada destinatario
  // (el seguimiento anónimo de su cuenta), y nunca lleva avisos de seguridad
  it.each([
    [
      'es',
      es,
      /respaldo/i,
      /UE/,
      /EE\. UU\./,
      /sin asociarlos a cada destinatario/,
      /ni son de seguridad/,
      /formulario de contacto/,
    ],
    [
      'en',
      en,
      /backup/i,
      /EU/,
      /US/,
      /without linking them to each recipient/,
      /nor security/,
      /contact form/,
    ],
  ])(
    'P1 (%s): Resend y Brevo, respaldos de los correos',
    (_i, textos, respaldo, ue, eeuu, anonimo, seguridad, contacto) => {
      const resend = linea(textos.privacy.section7.content, /Resend/);
      const brevo = linea(textos.privacy.section7.content, /Brevo/);
      for (const enProveedores of [resend, brevo]) {
        expect(enProveedores).toMatch(respaldo);
        expect(enProveedores).toMatch(ue);
      }
      expect(resend).toMatch(eeuu);
      // Los dos pueden llevar también los mensajes del formulario de contacto (revisor)
      for (const enProveedores of [resend, brevo])
        expect(enProveedores).toMatch(contacto);
      expect(brevo).toMatch(anonimo);
      expect(brevo).toMatch(seguridad);
      expect(brevo).not.toMatch(/anónima|anonymously/i);
    },
  );

  // Cookies §1: todas las claves de sessionStorage
  it.each([
    [
      'es',
      es,
      [
        /Google/,
        /arranque/i,
        /bucle/i,
        /recarg/i,
        // La vuelta tras entrar (vueltaTrasEntrar): la página y la cuenta que la dejó
        /la página a la que volver tras entrar/,
        /identificador interno de la cuenta/,
        /hasta que entras o cierras la pestaña/,
        // El aviso de un cierre forzado (avisoTrasElCierre), hasta enseñarlo en /login
        /el motivo de un cierre de sesión forzado/,
        /hasta que se muestra en la pantalla de entrar, entras o cierras sesión \(pasados 30 segundos ya no se muestra\)/,
        // 10 nov 2026: las que faltaban (avisoDeCierreForzado, googleOAuth, el scroll)
        /silencia los avisos de cierre de sesión durante 30 segundos después de cerrarla con el botón, que se borra al volver a entrar/,
        /la página a la que volver tras entrar con Google/,
        /hasta que vuelves de Google/,
        /las posiciones del scroll/,
        /hasta que recargas la página o cierras la pestaña/,
      ],
    ],
    [
      'en',
      en,
      [
        /Google/,
        /start-up/i,
        /loop/i,
        /reload/i,
        /the page to return to after signing in/,
        /internal identifier of the account/,
        /until you sign in or close the tab/,
        /the reason for a forced sign-out/,
        /until it is shown on the sign-in screen, you sign in or you sign out \(after 30 seconds it is no longer shown\)/,
        /silences sign-out notices for 30 seconds after you sign out with the button, which is cleared when you sign in again/,
        /the page to return to after signing in with Google/,
        /until you come back from Google/,
        /the scroll positions/,
        /until you reload the page or close the tab/,
      ],
    ],
  ])(
    'Cookies (%s): la lista de sessionStorage está completa',
    (_i, textos, patrones) => {
      const l = linea(textos.cookies.section1.content, /sessionStorage,/);

      for (const patron of patrones) expect(l).toMatch(patron);
    },
  );

  it.each([
    ['es', es, 'Última actualización: 8 de diciembre de 2026'],
    ['en', en, 'Last updated: 8 December 2026'],
  ])('Cookies (%s): fecha de la última actualización', (_i, textos, fecha) => {
    expect(textos.cookies.lastUpdated).toBe(fecha);
  });

  // CodeRabbit #11 y decisión de Agustín (5 dic 2026): los avisos van
  // encendidos por defecto, y el token solo se borra al cerrar sesión si el
  // cierre llega al servidor
  it.each([
    [
      'es',
      es,
      /activados por defecto/,
      /sin conexión, pueden seguir llegando avisos/,
    ],
    ['en', en, /on by default/, /offline, notifications may still/],
  ])(
    'Privacidad y Cookies (%s): encendidos por defecto y el cierre sin conexión',
    (_i, textos, porDefecto, sinConexion) => {
      expect(textos.privacy.section2.content).toMatch(porDefecto);
      expect(textos.privacy.section9.content).toMatch(sinConexion);
      expect(textos.cookies.section1.content).toMatch(porDefecto);
      expect(textos.cookies.section1.content).toMatch(sinConexion);
    },
  );

  // ADR-018 (5 dic 2026): lo que la app guarda de los avisos del móvil y del
  // «Más tarde» del hándicap, por cuenta en cada móvil y con los plazos del
  // código (30 y 7 días), sin borrarse al cerrar sesión
  it.each([
    [
      'es',
      es,
      [
        /Avisos del móvil[^\n]*para cada cuenta en este móvil[^\n]*«Ahora no»[^\n]*tarjeta o en la pantalla que los ofrecen[^\n]*30 días[^\n]*7 días[^\n]*activaste o los apagaste[^\n]*No se borran al cerrar sesión/,
        /«Más tarde»[^\n]*hándicap[^\n]*para cada cuenta en este móvil[^\n]*7 días[^\n]*No se borra al cerrar sesión/,
      ],
    ],
    [
      'en',
      en,
      [
        /Phone notifications[^\n]*for each account on this phone[^\n]*«Not now»[^\n]*card or the screen that offer them[^\n]*30 days[^\n]*7 days[^\n]*turned them on or off[^\n]*not deleted when you sign out/,
        /«Later»[^\n]*handicap[^\n]*for each account on this phone[^\n]*7 days[^\n]*not deleted when you sign out/,
      ],
    ],
  ])(
    'Cookies (%s): lo que se guarda de los avisos y del hándicap',
    (_i, textos, patrones) => {
      for (const patron of patrones)
        expect(textos.cookies.section1.content).toMatch(patron);
    },
  );

  // FS-03 (16 nov 2026): lo guardado sin cobertura caduca, y las dos políticas
  // dicen cuándo, con los mismos plazos que el código (48 h y 7 días)
  it.each([
    ['es', es, /48 horas[^.]*\. [^.]*7 días/],
    ['en', en, /48 hours[^.]*\. [^.]*7 days/],
  ])(
    'Privacidad y Cookies (%s): plazos de lo guardado sin cobertura',
    (_i, textos, plazos) => {
      expect(textos.privacy.section8.content).toMatch(plazos);
      expect(textos.cookies.section1.content).toMatch(plazos);
    },
  );

  // La marca de un cierre forzado o propio (device_revocation_handled), en
  // localStorage: dura hasta que vuelves a entrar, no hasta cerrar la pestaña
  it.each([
    [
      'es',
      es,
      [
        /marca de que hubo un cierre de sesión forzado o de que revocaste tu propio dispositivo/,
        /se borra al volver a entrar/,
      ],
    ],
    [
      'en',
      en,
      [
        /marker that there was a forced sign-out or that you revoked your own device/,
        /cleared when you sign in again/,
      ],
    ],
  ])(
    'Cookies (%s): la marca del cierre forzado, en localStorage',
    (_i, textos, patrones) => {
      const l = linea(
        textos.cookies.section1.content,
        /(Datos de funcionamiento|Operational data):/,
      );
      const antesDeSessionStorage = l.split(
        /En sessionStorage|In sessionStorage/,
      )[0];

      for (const patron of patrones)
        expect(antesDeSessionStorage).toMatch(patron);
    },
  );
});

describe('un solo nombre para los Términos', () => {
  const todos = (idioma) =>
    ['auth', 'common', 'legal', 'profile']
      .map((ns) =>
        readFileSync(`src/i18n/locales/${idioma}/${ns}.json`, 'utf8'),
      )
      .join(' ');

  it.each([
    ['es', /Términos de Servicio/i, 'Términos y condiciones'],
    ['en', /Terms of Service/i, 'Terms and Conditions'],
  ])(
    '%s: «%s» no aparece; el nombre es el de la casilla',
    (idioma, viejo, nuevo) => {
      const texto = todos(idioma);

      expect(texto).not.toMatch(viejo);
      expect(texto).toContain(nuevo);
    },
  );

  it.each([
    ['es', es],
    ['en', en],
  ])('%s: el título de los Términos usa ese nombre', (_i, textos) => {
    expect(textos.terms.title).toMatch(
      /Términos y condiciones|Terms and Conditions/,
    );
  });
});

// Revisión de la baja y las denuncias (1 dic 2026): la privacidad dice qué se guarda
// de una denuncia y cuánto, y la baja nombra la inscripción en una competición que
// no ha terminado, que también desactiva en vez de borrar (un jugador emparejado
// descuadraría los partidos de los demás)
describe('denuncias y baja con una competición en marcha', () => {
  it.each([
    ['es', es, /denuncias?/i, /motivo/i, /se borra[n]? .*(eliminar|elimina)/i],
    ['en', en, /report/i, /reason/i, /deleted .*(delete|deleted)/i],
  ])(
    '%s: la privacidad cuenta qué se guarda de una denuncia y cuándo se borra',
    (_i, textos, denuncia, motivo, borrado) => {
      const datos = textos.privacy.section2.content;
      const linea = datos.split('\n').find((l) => denuncia.test(l)) ?? '';
      expect(linea).toMatch(motivo);
      expect(textos.privacy.section9.content).toMatch(borrado);
    },
  );

  it.each([
    [
      'es',
      es,
      /avisos que nos llegan por correo se borran de nuestro buzón cuando los hemos tramitado/i,
    ],
    [
      'en',
      en,
      /notices that reach us by email are deleted from our mailbox once we have dealt with them/i,
    ],
  ])(
    '%s: los avisos por correo (denuncias y bajas) se borran del buzón al tramitarlos',
    (_i, textos, buzon) => {
      // El aviso de una denuncia o de una baja lleva el correo de la persona y
      // no lo alcanza el borrado de la base de datos (decisión de Agustín, 1 dic 2026)
      expect(textos.privacy.section9.content).toMatch(buzon);
    },
  );

  it.each([
    [
      'es',
      es,
      /inscrit[oa] en una competición que no ha terminado/i,
      /en una competición o una partida que no ha terminado/i,
    ],
    [
      'en',
      en,
      /enrolled in a competition that has not finished/i,
      /in a competition or a match that has not finished/i,
    ],
  ])(
    '%s: la baja nombra la competición en marcha en privacidad, términos y la página',
    (_i, textos, enMarcha, enLaPagina) => {
      expect(textos.privacy.section9.content).toMatch(enMarcha);
      expect(textos.terms.section8.content).toMatch(enMarcha);
      // 2 dic 2026: en la página, lo que impide eliminarla (`blocked`)
      expect(perfiles[_i].deleteAccount.whatHappens.blocked).toMatch(
        enLaPagina,
      );
    },
  );

  // 2 dic 2026 (revisión): la API también bloquea con una solicitud pendiente, una
  // invitación sin responder, siendo vicecapitán o estando emparejado
  it.each([
    [
      'es',
      es,
      [
        /solicitud/i,
        /invitación sin responder/i,
        /vicecapitán/i,
        /emparejad[oa]/i,
      ],
      /(solicitud|invitación) pendiente/i,
    ],
    [
      'en',
      en,
      [/request/i, /unanswered invitation/i, /vice-captain/i, /paired/i],
      /pending request or invitation/i,
    ],
  ])(
    '%s: la baja dice también la solicitud, la invitación, el vicecapitán y el emparejado',
    (_i, textos, casos, enLaPagina) => {
      for (const bloque of [
        textos.privacy.section9.content,
        textos.terms.section8.content,
      ])
        for (const caso of casos) expect(bloque).toMatch(caso);
      expect(perfiles[_i].deleteAccount.whatHappens.blocked).toMatch(
        enLaPagina,
      );
    },
  );
});

// CodeRabbit (PR #117): la base de la ubicación (apartado 3) nombra también la app,
// para darla y para retirarla, como el apartado 5
it.each([
  [
    'es',
    es,
    /en el navegador o en la aplicación/i,
    /permisos de la aplicación/i,
  ],
  ['en', en, /in the browser or in the app/i, /app's permissions/i],
])(
  '%s: la ubicación se da y se retira en el navegador o en la app (apartado 3)',
  (_i, textos, canal, retirar) => {
    const lineas = textos.privacy.section3.content
      .split('\n')
      .filter((l) => /ubicación|location/i.test(l));
    expect(lineas.length).toBeGreaterThan(0);
    for (const l of lineas) expect(l).toMatch(canal);
    expect(lineas[0]).toMatch(retirar);
  },
);

/**
 * Entrar con Apple (ADR-016, 3 dic 2026): la Privacidad dice qué da Apple, que el
 * correo puede ser de reenvío, que su token se guarda cifrado solo para retirar el
 * acceso al desvincular o eliminar la cuenta, y que Apple es un proveedor. Las
 * Cookies, que la comprobación de la ida también vale para Apple.
 *
 *   #  documento / apartado      | dice
 *   ---|-------------------------|-------------------------------------------------
 *   1  Privacidad, datos         | identificador, correo de reenvío, nombre 1.ª vez, token
 *   2  Privacidad, proveedores   | Apple (EE. UU.)
 *   3  Privacidad, conservación  | token cifrado; al desvincular o eliminar, se retira;
 *                               | se guarda hasta que Apple lo confirma, que puede tardar
 *   4  Cookies, sessionStorage   | la comprobación de Google o de Apple
 *   5  Cookies, app de Android   | esa comprobación, en localStorage 10 minutos; en la web, en la pestaña
 */
describe('Apple en los textos legales (ADR-016)', () => {
  it.each([
    [
      'es',
      es,
      [
        /Si entras con Apple/,
        /reenvío de Apple/,
        /solo la primera vez, tu nombre/,
        /token/,
      ],
      /- Apple: inicio de sesión con Apple[^\n]*\(EE\. UU\.\)/,
      [
        /token de Apple se guarda cifrado/,
        /desvinculas o eliminas tu cuenta/,
        /retire nuestro acceso/,
        // Si Apple no confirma la revocación (API ADR-060): unos 8 días de
        // reintentos y se borra 30 días después
        /Si Apple no lo confirma, guardamos el identificador de tu cuenta de Apple y el token cifrado/,
        /durante unos 8 días[^.]*30 días después/,
        // Borrar la cuenta de Apple que era la única forma de entrar (API ADR-062)
        /Si borras tu cuenta de Apple y era tu única forma de entrar, eliminamos tu cuenta de Comeback Golf/,
      ],
      /inicio de sesión con Google o con Apple/,
      /app de Android[^\n]*Google o con Apple[^\n]*localStorage[^\n]*10 minutos[^\n]*sessionStorage/,
    ],
    [
      'en',
      en,
      [
        /If you sign in with Apple/,
        /Apple forwarding address/,
        /only the first time, your name/,
        /token/,
      ],
      /- Apple: sign-in with Apple[^\n]*\(US\)/,
      [
        /Apple token is kept encrypted/,
        /unlink it or delete your account/,
        /remove our access/,
        /If Apple does not confirm it, we keep your Apple account identifier and the encrypted token/,
        /for about 8 days[^.]*30 days later/,
        /If you delete your Apple account and it was your only way to sign in, we delete your Comeback Golf account/,
      ],
      /signing in with Google or Apple/,
      /Android app[^\n]*Google or Apple[^\n]*localStorage[^\n]*10 minutes[^\n]*sessionStorage/,
    ],
  ])('%s', (_i, textos, datos, proveedor, conservacion, cookies, enLaApp) => {
    for (const patron of datos)
      expect(textos.privacy.section2.content).toMatch(patron);
    expect(textos.privacy.section7.content).toMatch(proveedor);
    for (const patron of conservacion)
      expect(textos.privacy.section9.content).toMatch(patron);
    expect(textos.cookies.section1.content).toMatch(cookies);
    expect(textos.cookies.section1.content).toMatch(enLaApp);
  });
});
