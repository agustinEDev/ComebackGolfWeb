import { describe, it, expect, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import es from '../../i18n/locales/es/common.json';
import en from '../../i18n/locales/en/common.json';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';
import LineaDeTuVuelta from './LineaDeTuVuelta';

// «Tu vuelta» (Agustín, 8 dic 2026, opción B): grande el número de la
// partida; debajo, más pequeña y solo si es distinta, la del hándicap entero
const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'es',
    fallbackLng: 'es',
    // Solo `common`, que se carga al arrancar: la partida compartida no carga
    // `scoring`, y sin sus textos se veían las claves (revisión del 8 dic 2026)
    ns: ['common'],
    defaultNS: 'common',
    resources: { es: { common: es }, en: { common: en } },
    interpolation: { escapeValue: false },
  });
});

const pinta = async (lng, props) => {
  await i18n.changeLanguage(lng);
  return render(
    <I18nextProvider i18n={i18n}>
      <LineaDeTuVuelta testId="mi-vuelta" {...props} />
    </I18nextProvider>,
  );
};

describe('LineaDeTuVuelta', () => {
  it.each([
    ['es', 'Tu vuelta: +2', 'Con tu hándicap entero: +1'],
    ['en', 'Your round: +2', 'With your full handicap: +1'],
  ])('textos (%s)', async (lng, grande, pequena) => {
    await pinta(lng, { valor: '+2', conHandicapEntero: '+1' });
    expect(screen.getByTestId('mi-vuelta')).toHaveTextContent(grande);
    expect(screen.getByTestId('mi-vuelta-full')).toHaveTextContent(pequena);
  });

  it('sin la del hándicap entero, una sola línea', async () => {
    await pinta('es', { valor: '+2' });
    expect(screen.getByTestId('mi-vuelta')).toHaveTextContent('Tu vuelta: +2');
    expect(screen.queryByTestId('mi-vuelta-full')).toBeNull();
  });

  it('la grande es más grande que la pequeña', async () => {
    await pinta('es', { valor: '+2', conHandicapEntero: '+1' });
    expect(screen.getByTestId('mi-vuelta').className).toMatch(/text-base/);
    expect(screen.getByTestId('mi-vuelta-full').className).toMatch(/text-xs/);
  });

  it('sin valor no pinta nada', async () => {
    const { container } = await pinta('es', { valor: null });
    expect(container).toBeEmptyDOMElement();
  });

  it('axe no encuentra nada', async () => {
    await pinta('es', { valor: '+2', conHandicapEntero: '+1' });
    expect(await violacionesDeAccesibilidad()).toEqual([]);
  });
});
