import { describe, it, expect } from 'vitest';
import {
  debePreguntarAlAbrir,
  rutaDondeSePuedePreguntar,
} from './preguntaDeAvisosAlAbrir';

// La pantalla de los avisos al abrir la app (web ADR-019; Agustín, 8 dic 2026,
// opción B). Tabla de casos del informe: P1-P9 son las condiciones, R1-R4 las
// rutas donde espera
const TODO_BIEN = {
  disponible: true,
  cuenta: 'u-1',
  confirmada: true,
  permiso: 'sin_preguntar',
  eleccion: null,
  aplazada: false,
  yaPreguntada: false,
  ruta: '/dashboard',
};

describe('debePreguntarAlAbrir', () => {
  it('P0: con todo a favor, pregunta', () => {
    expect(debePreguntarAlAbrir(TODO_BIEN)).toBe(true);
  });

  it.each([
    ['P1 en el navegador o la PWA (sin el plugin)', { disponible: false }],
    ['P2 sin cuenta', { cuenta: null }],
    ['P2 cuenta vacía', { cuenta: '' }],
    ['P3 con la sesión sin confirmar', { confirmada: false }],
    ['P4 con el permiso concedido', { permiso: 'concedido' }],
    ['P5 con el permiso denegado', { permiso: 'denegado' }],
    ['P6 sin saber el permiso', { permiso: null }],
    ['P7 la cuenta los apagó en este móvil', { eleccion: 'apagados' }],
    ['P8 aplazada («Ahora no» de hace menos de 30 días)', { aplazada: true }],
    ['P9 ya se le preguntó en esta carga', { yaPreguntada: true }],
    ['R1 en una página pública', { ruta: '/' }],
  ])('%s: no pregunta', (_caso, cambio) => {
    expect(debePreguntarAlAbrir({ ...TODO_BIEN, ...cambio })).toBe(false);
  });

  it('con «activados» (pulsó Activar antes) y el permiso aún sin preguntar, pregunta', () => {
    expect(debePreguntarAlAbrir({ ...TODO_BIEN, eleccion: 'activados' })).toBe(
      true,
    );
  });
});

describe('rutaDondeSePuedePreguntar', () => {
  it.each([
    ['/dashboard'],
    ['/feed'],
    ['/competitions'],
    ['/competitions/abc'],
    ['/profile'],
    ['/friends'],
  ])('%s: sí', (ruta) => {
    expect(rutaDondeSePuedePreguntar(ruta)).toBe(true);
  });

  it.each([
    // R1: públicas (portada, arranque de la app, entrar, registro, legales)
    ['/'],
    ['/start'],
    ['/login'],
    ['/register'],
    ['/pricing'],
    ['/privacy'],
    ['/competitions/abc/leaderboard'],
    // R2: entrar, verificar, restablecer, volver de un proveedor, enlaces de
    // un solo uso
    ['/verify-email'],
    ['/forgot-password'],
    ['/reset-password/token'],
    ['/auth/google/callback'],
    ['/auth/apple/callback'],
    ['/confirm-email-change'],
    ['/confirm-email-change/token'],
    ['/delete-account'],
    // R3: Términos pendientes, completar el perfil y dispositivos
    ['/accept-terms'],
    ['/auth/complete-profile'],
    ['/profile/devices'],
    // R4: la anotación (inmersiva, en el campo)
    ['/player/matches/m1/scoring'],
    ['/player/groups/g1/scoring'],
    ['/quick-matches/q1/scoring'],
    ['/quick-matches/q1/scoring/'],
    ['/LOGIN'],
    // Revisión del 8 dic: la anotación como la ve el router, y las de error
    ['/Player/Matches/m1/SCORING'],
    ['/unauthorized'],
    ['/ruta-que-no-existe'],
    // CodeRabbit: en otras mayúsculas el router las abre igual
    ['/START'],
    ['/PRICING'],
    ['/Profile/Devices'],
    ['/competitions/abc/LEADERBOARD'],
  ])('%s: no', (ruta) => {
    expect(rutaDondeSePuedePreguntar(ruta)).toBe(false);
  });
});
