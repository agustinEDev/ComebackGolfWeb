import { describe, it, expect, beforeEach } from 'vitest';
import {
  apuntaLosTelefonos,
  olvidaLosTelefonos,
  telefonosDe,
} from './agendaDelTelefono';

describe('los teléfonos de los invitados (solo en memoria)', () => {
  beforeEach(() => olvidaLosTelefonos());

  it('los de una partida, para la pantalla de anotar', () => {
    const lista = [{ firstName: 'Juan', lastName: null, telefono: '+34 600' }];
    apuntaLosTelefonos('q1', lista);
    expect(telefonosDe('q1')).toEqual(lista);
    expect(telefonosDe('q2')).toEqual([]);
  });

  it('sin partida o sin teléfonos, nada', () => {
    apuntaLosTelefonos(null, [{ firstName: 'J', telefono: '+1' }]);
    apuntaLosTelefonos('q1', []);
    expect(telefonosDe('q1')).toEqual([]);
    expect(telefonosDe(null)).toEqual([]);
  });

  it('no toca el almacenamiento del navegador', () => {
    const antes = JSON.stringify({ ...globalThis.localStorage });
    apuntaLosTelefonos('q1', [{ firstName: 'Juan', telefono: '+34 600' }]);
    expect(JSON.stringify({ ...globalThis.localStorage })).toBe(antes);
  });
});
