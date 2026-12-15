import { describe, it, expect } from 'vitest';
import {
  mensajeDeLaInvitacion,
  mensajeDelTorneo,
} from './mensajeDeLaInvitacion';

// «Juan, te invito a jugar en Abama el sábado con Comeback Golf:» (R1-R5):
// con su nombre, el campo si se sabe y cuándo (hoy, o el día de la semana
// si es en los próximos días). WhatsApp deja editarlo antes de mandarlo
const t = (clave, opciones) =>
  opciones ? `${clave}(${JSON.stringify(opciones)})` : clave;
const AHORA = new Date('2026-12-15T10:00:00');

describe('mensajeDeLaInvitacion', () => {
  it('hoy y en su campo', () => {
    expect(
      mensajeDeLaInvitacion(t, {
        nombre: 'Juan',
        campo: 'Abama',
        fecha: '2026-12-15T08:00:00',
        ahora: AHORA,
        idioma: 'es',
      }),
    ).toBe(
      'organiser.personal.message({"name":"Juan","where":"organiser.personal.where({\\"course\\":\\"Abama\\"})","when":"organiser.personal.today"})',
    );
  });

  it('otro día de la semana que viene: su nombre', () => {
    const texto = mensajeDeLaInvitacion(t, {
      nombre: 'Juan',
      campo: 'Abama',
      fecha: '2026-12-19T09:00:00',
      ahora: AHORA,
      idioma: 'es',
    });
    expect(texto).toContain('organiser.personal.onDay(');
    expect(texto).toContain('sábado');
  });

  it.each([
    ['sin fecha', null],
    ['una fecha que no se lee', 'mañana'],
    ['pasada', '2026-12-10T09:00:00'],
    ['de aquí a más de una semana', '2027-01-30T09:00:00'],
  ])('%s: sin cuándo', (_caso, fecha) => {
    const texto = mensajeDeLaInvitacion(t, {
      nombre: 'Juan',
      campo: 'Abama',
      fecha,
      ahora: AHORA,
      idioma: 'es',
    });
    expect(texto).toContain('"when":""');
  });

  it('sin campo, sin dónde', () => {
    expect(
      mensajeDeLaInvitacion(t, {
        nombre: 'Juan',
        campo: null,
        fecha: null,
        ahora: AHORA,
        idioma: 'es',
      }),
    ).toBe('organiser.personal.message({"name":"Juan","where":"","when":""})');
  });

  it('un idioma que no se lee no rompe', () => {
    expect(() =>
      mensajeDeLaInvitacion(t, {
        nombre: 'Juan',
        campo: 'Abama',
        fecha: '2026-12-19T09:00:00',
        ahora: AHORA,
        idioma: 'es_ES',
      }),
    ).not.toThrow();
  });
});

describe('mensajeDelTorneo', () => {
  it('con su nombre y el del torneo; sin torneo, vacío', () => {
    expect(mensajeDelTorneo(t, { nombre: 'Juan', torneo: 'Copa' })).toBe(
      `organiser.personal.messageCompetition(${JSON.stringify({ name: 'Juan', competition: 'Copa' })})`,
    );
    expect(mensajeDelTorneo(t, { nombre: 'Juan', torneo: null })).toBe(
      `organiser.personal.messageCompetition(${JSON.stringify({ name: 'Juan', competition: '' })})`,
    );
  });
});
