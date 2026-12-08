import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import es from '../../i18n/locales/es/feed.json';
import en from '../../i18n/locales/en/feed.json';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

const { default: DialogoDeAvisos } = await import('./DialogoDeAvisos');

// Los textos decididos por Agustín el 8 dic 2026 (el tercer motivo, cambiado
// el mismo día), al pie de la letra (web
// ADR-019), con la configuración real de i18next
const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'es',
    fallbackLng: 'es',
    ns: ['feed'],
    defaultNS: 'feed',
    resources: { es: { feed: es }, en: { feed: en } },
    interpolation: { escapeValue: false },
  });
});

const pinta = async (lng) => {
  await i18n.changeLanguage(lng);
  return render(
    <I18nextProvider i18n={i18n}>
      <DialogoDeAvisos alContinuar={vi.fn()} alAplazar={vi.fn()} />
    </I18nextProvider>,
  );
};

const TEXTOS = {
  es: {
    titulo: 'No te pierdas nada',
    intro: 'Te avisaremos cuando:',
    lista: [
      'te inviten a un torneo o acepten tu inscripción',
      'alguien quiera ser tu amigo',
      'te den tu hora de salida o haya resultado de tus partidas',
      'haya algo pendiente que necesite tu respuesta',
    ],
    noche:
      'Nunca de noche: entre las 23:00 y las 8:00 no te molestamos. Puedes apagarlos cuando quieras en tu perfil.',
    botones: ['Continuar', 'Ahora no'],
  },
  en: {
    titulo: "Don't miss a thing",
    intro: "We'll let you know when:",
    lista: [
      "you're invited to a tournament or your entry is accepted",
      'someone wants to be your friend',
      'you get your tee time or your matches have a result',
      'something needs your answer',
    ],
    noche:
      "Never at night: we won't disturb you between 11 pm and 8 am. You can turn them off anytime in your profile.",
    botones: ['Continue', 'Not now'],
  },
};

describe('DialogoDeAvisos: textos y accesibilidad', () => {
  it.each([['es'], ['en']])('textos exactos (%s)', async (lng) => {
    const textos = TEXTOS[lng];
    await pinta(lng);
    const dialogo = screen.getByRole('dialog', { name: textos.titulo });
    expect(within(dialogo).getByText(textos.intro)).toBeInTheDocument();
    const items = within(dialogo)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(items).toEqual(textos.lista);
    expect(within(dialogo).getByText(textos.noche)).toBeInTheDocument();
    const botones = within(dialogo)
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(botones).toEqual(textos.botones);
    // La descripción del diálogo es todo lo que explica
    expect(dialogo).toHaveAccessibleDescription(
      expect.stringContaining(textos.lista[3]),
    );
  });

  // CodeRabbit: en una pantalla baja (apaisado, 360×560) se desplaza el fondo
  // y la caja queda arriba, sin perder el título ni los botones
  it('se desplaza en pantallas bajas (fondo desplazable, caja centrada si cabe)', async () => {
    await pinta('es');
    const fondo = screen.getByRole('dialog');
    expect(fondo.className).toMatch(/overflow-y-auto/);
    expect(fondo.firstElementChild.className).toMatch(/my-auto/);
  });

  it.each([['es'], ['en']])('axe no encuentra nada (%s)', async (lng) => {
    await pinta(lng);
    expect(await violacionesDeAccesibilidad()).toEqual([]);
  });
});
