import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PAQUETE_DE_LA_APP } from './utils/enlaceDeVueltaALaApp';

/**
 * El manifiesto de la web declara la app de Android como «relacionada»: es lo que
 * deja a Chrome contestar `getInstalledRelatedApps` (el botón «Abrir en la app»
 * solo sale en Android si la app está). Sin preferirla: la web se sigue pudiendo
 * instalar como siempre.
 */
const config = readFileSync(resolve(process.cwd(), 'vite.config.js'), 'utf8');
const manifiesto = config.split('manifest: {', 2)[1] ?? '';

describe('el manifiesto y la app de Android', () => {
  it('declara solo nuestra app de Play como relacionada', () => {
    const relacionadas = /related_applications:\s*\[([^\]]*)\]/.exec(
      manifiesto,
    )?.[1];
    expect(relacionadas).toBeDefined();
    expect(relacionadas).toMatch(/platform:\s*'play'/);
    expect(relacionadas).toMatch(new RegExp(`id:\\s*'${PAQUETE_DE_LA_APP}'`));
    expect(relacionadas.match(/platform:/g)).toHaveLength(1);
  });

  it('no la prefiere: el aviso de instalar la web no cambia', () => {
    expect(manifiesto).toMatch(/prefer_related_applications:\s*false/);
  });
});
