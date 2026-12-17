import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * El manifiesto de la web declara la app de Android como «relacionada»: es lo que
 * deja a Chrome contestar `getInstalledRelatedApps` («Abrir en la app» en Android
 * solo sale si la app está). Sin preferirla: la web se sigue pudiendo instalar.
 * La lista vive en `utils/appDeLasTiendas` (con su test); aquí, que el manifiesto
 * la use tal cual y no la prefiera.
 */
const config = readFileSync(resolve(process.cwd(), 'vite.config.js'), 'utf8');

describe('el manifiesto y la app de Android', () => {
  it('usa la lista de apps relacionadas de la app de las tiendas', () => {
    expect(config).toContain(
      "import { APPS_RELACIONADAS } from './src/utils/appDeLasTiendas.js';",
    );
    expect(config).toContain('related_applications: [...APPS_RELACIONADAS],');
  });

  it('no la prefiere: el aviso de instalar la web no cambia', () => {
    expect(config).toContain('prefer_related_applications: false,');
    expect(config).not.toContain('prefer_related_applications: true');
  });
});
