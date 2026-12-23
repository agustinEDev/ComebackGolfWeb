import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  recuerdaElPanel,
  lasPendientesGuardadas,
  olvidaTodo,
} from './loUltimoConocido';

/**
 * El aviso de la ficha de la RFEG, en lo guardado del panel (23 dic 2026,
 * CodeRabbit): sin él, abrir la app sin red perdía la fila de «Confirma tu ficha».
 *
 *   P1 se guarda pendiente              | vuelve true
 *   P2 se guarda que no                 | vuelve false
 *   P3 un panel de antes, sin el campo  | sigue valiendo; el aviso vale false
 *   P4 un valor que no es true          | false, al guardar y al leer
 *   P5 lo que se guarda                 | el sí o el no, nunca la licencia
 */
describe('loUltimoConocido, el aviso de la ficha', () => {
  let guardado;
  const elGuardado = () => {
    const [[clave, crudo]] = [...guardado.entries()];
    return { clave, panel: JSON.parse(crudo) };
  };

  beforeEach(() => {
    guardado = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
      setItem: (k, v) => guardado.set(k, String(v)),
      removeItem: (k) => guardado.delete(k),
    });
    olvidaTodo();
  });

  it.each([
    ['P1', true, true],
    ['P2', false, false],
    ['P4', 'true', false],
    ['P4', 1, false],
    ['P4', undefined, false],
  ])('%s: guardado %j vuelve %j', (_caso, valor, esperado) => {
    recuerdaElPanel('u-1', {
      pendientes: { pendingInvitations: 2, fichaPendiente: valor },
    });

    const leido = lasPendientesGuardadas('u-1');

    expect(leido.fichaPendiente).toBe(esperado);
    expect(leido.pendingInvitations).toBe(2);
    expect(elGuardado().panel.pendientes.fichaPendiente).toBe(esperado);
  });

  it.each([[undefined], ['true'], [1]])(
    'P3/P4: un panel guardado con %j sigue valiendo y el aviso vale false',
    (valor) => {
      recuerdaElPanel('u-1', {
        pendientes: { pendingInvitations: 2, fichaPendiente: true },
      });
      const { clave, panel } = elGuardado();
      if (valor === undefined) delete panel.pendientes.fichaPendiente;
      else panel.pendientes.fichaPendiente = valor;
      guardado.set(clave, JSON.stringify(panel));

      const leido = lasPendientesGuardadas('u-1');

      expect(leido.fichaPendiente).toBe(false);
      expect(leido.pendingInvitations).toBe(2);
    },
  );

  it('P5: se guarda el sí o el no, nunca la licencia', () => {
    recuerdaElPanel('u-1', {
      pendientes: { fichaPendiente: true, rfegLicence: 'GC01234567' },
    });

    expect([...guardado.values()].join('')).not.toContain('GC01234567');
  });
});
